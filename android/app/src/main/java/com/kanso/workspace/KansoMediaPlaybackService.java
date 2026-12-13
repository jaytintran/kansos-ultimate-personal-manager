package com.kanso.workspace;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.annotation.Nullable;

public class KansoMediaPlaybackService extends Service {

    public static final String CHANNEL_ID = "kanso_streamer_media";
    public static final int NOTIFICATION_ID = 4207;

    public static final String ACTION_START_OR_UPDATE = "com.kanso.workspace.MEDIA_START_OR_UPDATE";
    public static final String ACTION_STOP_SERVICE = "com.kanso.workspace.MEDIA_STOP_SERVICE";
    public static final String ACTION_NOTIFY_PLAY = "com.kanso.workspace.MEDIA_NOTIFY_PLAY";
    public static final String ACTION_NOTIFY_PAUSE = "com.kanso.workspace.MEDIA_NOTIFY_PAUSE";
    public static final String ACTION_NOTIFY_NEXT = "com.kanso.workspace.MEDIA_NOTIFY_NEXT";
    public static final String ACTION_NOTIFY_PREV = "com.kanso.workspace.MEDIA_NOTIFY_PREV";
    public static final String ACTION_NOTIFY_STOP = "com.kanso.workspace.MEDIA_NOTIFY_STOP";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SUBTITLE = "subtitle";
    public static final String EXTRA_PLAYING = "playing";
    public static final String EXTRA_SHOW_TRACK_CONTROLS = "showTrackControls";
    public static final String EXTRA_SOURCE = "source";

    public interface ControlListener {
        void onMediaControl(String action, String source);
    }

    public interface SleepTimerListener {
        void onSleepTimerState(String source, int remainingSeconds, boolean active, boolean ended);
    }

    private static volatile ControlListener controlListener;
    private static volatile SleepTimerListener sleepTimerListener;
    private static volatile KansoYouTubeAudioManager sharedYoutubeManager;
    private static volatile KansoMediaPlaybackService activeInstance;

    private static final Handler SLEEP_HANDLER = new Handler(Looper.getMainLooper());
    private static boolean sleepActive = false;
    private static int sleepRemainingSeconds = 0;
    private static String sleepSource = "streamer";
    private static String sleepTitle = "Kanso Media";

    private static final Runnable SLEEP_TICK_RUNNABLE = new Runnable() {
        @Override
        public void run() {
            if (!sleepActive) return;

            sleepRemainingSeconds = Math.max(0, sleepRemainingSeconds - 1);

            if (sleepRemainingSeconds <= 0) {
                finishSleepTimerSilently();
                return;
            }

            if (sharedYoutubeManager != null) {
                float mult = sleepRemainingSeconds <= 15
                    ? Math.max(0.02f, sleepRemainingSeconds / 15.0f)
                    : 1.0f;
                sharedYoutubeManager.setMixFadeMultiplier(mult);
            }

            SleepTimerListener stListener = sleepTimerListener;
            if (stListener != null && !MainActivity.isAppBackgrounded) {
                stListener.onSleepTimerState(sleepSource, sleepRemainingSeconds, true, false);
            }

            SLEEP_HANDLER.postDelayed(this, 1000L);
        }
    };

    public static synchronized KansoYouTubeAudioManager getYouTubeAudioManager(Context context) {
        if (sharedYoutubeManager == null && context != null) {
            sharedYoutubeManager = new KansoYouTubeAudioManager(context.getApplicationContext());
        }
        return sharedYoutubeManager;
    }

    public static void setControlListener(ControlListener listener) {
        controlListener = listener;
    }

    public static void setSleepTimerListener(SleepTimerListener listener) {
        sleepTimerListener = listener;
    }

    public static void startSleepTimer(int durationSeconds, String source, String title) {
        int safeDuration = Math.max(1, durationSeconds);
        SLEEP_HANDLER.post(() -> {
            SLEEP_HANDLER.removeCallbacks(SLEEP_TICK_RUNNABLE);
            sleepActive = true;
            sleepRemainingSeconds = safeDuration;
            sleepSource = (source != null && !source.isEmpty()) ? source : "streamer";
            sleepTitle = (title != null && !title.isEmpty()) ? title : "Kanso Media";

            if (sharedYoutubeManager != null) {
                float mult = safeDuration <= 15 ? Math.max(0.02f, safeDuration / 15.0f) : 1.0f;
                sharedYoutubeManager.setMixFadeMultiplier(mult);
            }

            SleepTimerListener stListener = sleepTimerListener;
            if (stListener != null) {
                stListener.onSleepTimerState(sleepSource, sleepRemainingSeconds, true, false);
            }

            SLEEP_HANDLER.postDelayed(SLEEP_TICK_RUNNABLE, 1000L);
        });
    }

    public static void cancelSleepTimer() {
        SLEEP_HANDLER.post(() -> {
            boolean wasActive = sleepActive;
            SLEEP_HANDLER.removeCallbacks(SLEEP_TICK_RUNNABLE);
            sleepActive = false;
            sleepRemainingSeconds = 0;
            if (sharedYoutubeManager != null) {
                sharedYoutubeManager.setMixFadeMultiplier(1.0f);
            }
            if (wasActive) {
                SleepTimerListener stListener = sleepTimerListener;
                if (stListener != null) {
                    stListener.onSleepTimerState(sleepSource, 0, false, false);
                }
            }
        });
    }

    private static void finishSleepTimerSilently() {
        SLEEP_HANDLER.removeCallbacks(SLEEP_TICK_RUNNABLE);
        String endedSource = sleepSource;
        sleepActive = false;
        sleepRemainingSeconds = 0;

        if (sharedYoutubeManager != null) {
            sharedYoutubeManager.pauseAll();
            sharedYoutubeManager.setMixFadeMultiplier(1.0f);
        }

        ControlListener ctrl = controlListener;
        if (ctrl != null) {
            ctrl.onMediaControl("pause", endedSource);
        }

        SleepTimerListener stListener = sleepTimerListener;
        if (stListener != null) {
            stListener.onSleepTimerState(endedSource, 0, false, true);
        }

        MainActivity.backgroundAudioActive = false;
        MainActivity.keepWebViewAwakeForMedia = false;

        KansoMediaPlaybackService instance = activeInstance;
        if (instance != null) {
            instance.stopPlaybackService();
        }
    }

    private PowerManager.WakeLock wakeLock;
    private MediaSession mediaSession;
    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private boolean hasAudioFocus = false;
    private String lastTitle = "Kanso Media";
    private String lastSubtitle = "Playing in background";
    private String lastSource = "streamer";
    private boolean lastShowTrackControls = false;

    private final AudioManager.OnAudioFocusChangeListener focusChangeListener = focusChange -> {
        KansoYouTubeAudioManager ytMgr = sharedYoutubeManager;
        if (ytMgr == null || !ytMgr.hasAnySlots()) return;

        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
            hasAudioFocus = false;
            ytMgr.pauseAll();
            MainActivity.backgroundAudioActive = false;
            releaseWakeLock();
            updateMediaSession(lastTitle, "Paused", false);
            startServiceForeground(buildNotification(lastTitle, "Paused", false, lastShowTrackControls));
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            ytMgr.pauseAllForFocusLoss();
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            ytMgr.setMixFadeMultiplier(0.25f);
        } else if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
            float sleepMult = (sleepActive && sleepRemainingSeconds > 0 && sleepRemainingSeconds <= 15)
                ? Math.max(0.02f, sleepRemainingSeconds / 15.0f)
                : 1.0f;
            ytMgr.setMixFadeMultiplier(sleepMult);
            ytMgr.resumeFocusPausedSlots();
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        activeInstance = this;
        getYouTubeAudioManager(this);
        ensureNotificationChannel();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kanso:streamer_audio");
            wakeLock.setReferenceCounted(false);
        }
        initMediaSession();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START_OR_UPDATE;

        if (ACTION_STOP_SERVICE.equals(action)) {
            stopPlaybackService();
            return START_NOT_STICKY;
        }

        if (ACTION_NOTIFY_PLAY.equals(action)) {
            if (sharedYoutubeManager != null && sharedYoutubeManager.hasAnySlots()) {
                sharedYoutubeManager.resumeAll();
                requestMixAudioFocus();
            }
            ControlListener listener = controlListener;
            if (listener != null) {
                listener.onMediaControl("play", lastSource);
            }
            MainActivity.backgroundAudioActive = true;
            acquireWakeLock();
            updateMediaSession(lastTitle, lastSubtitle, true);
            startServiceForeground(buildNotification(lastTitle, lastSubtitle, true, lastShowTrackControls));
            return START_NOT_STICKY;
        }

        if (ACTION_NOTIFY_PAUSE.equals(action)) {
            if (sharedYoutubeManager != null && sharedYoutubeManager.hasAnySlots()) {
                sharedYoutubeManager.pauseAll();
            }
            ControlListener listener = controlListener;
            if (listener != null) {
                listener.onMediaControl("pause", lastSource);
            }
            if (lastShowTrackControls || (sharedYoutubeManager != null && sharedYoutubeManager.hasAnySlots())) {
                MainActivity.backgroundAudioActive = false;
                MainActivity.keepWebViewAwakeForMedia = false;
                releaseWakeLock();
                abandonMixAudioFocus();
                updateMediaSession(lastTitle, "Paused", false);
                startServiceForeground(buildNotification(lastTitle, "Paused", false, lastShowTrackControls));
            } else {
                stopPlaybackService();
            }
            return START_NOT_STICKY;
        }

        if (ACTION_NOTIFY_NEXT.equals(action)) {
            ControlListener listener = controlListener;
            if (listener != null) {
                listener.onMediaControl("next", lastSource);
            }
            return START_NOT_STICKY;
        }

        if (ACTION_NOTIFY_PREV.equals(action)) {
            ControlListener listener = controlListener;
            if (listener != null) {
                listener.onMediaControl("previous", lastSource);
            }
            return START_NOT_STICKY;
        }

        if (ACTION_NOTIFY_STOP.equals(action)) {
            if (sharedYoutubeManager != null && sharedYoutubeManager.hasAnySlots()) {
                sharedYoutubeManager.stopAll();
            }
            ControlListener listener = controlListener;
            if (listener != null) {
                listener.onMediaControl("stop", lastSource);
            }
            stopPlaybackService();
            return START_NOT_STICKY;
        }

        String title = intent != null ? intent.getStringExtra(EXTRA_TITLE) : null;
        String subtitle = intent != null ? intent.getStringExtra(EXTRA_SUBTITLE) : null;
        String source = intent != null ? intent.getStringExtra(EXTRA_SOURCE) : null;
        boolean playing = intent == null || intent.getBooleanExtra(EXTRA_PLAYING, true);
        boolean showTrackControls = intent != null && intent.getBooleanExtra(EXTRA_SHOW_TRACK_CONTROLS, false);

        if (title == null || title.trim().isEmpty()) {
            title = "Kanso Media";
        }
        if (subtitle == null || subtitle.trim().isEmpty()) {
            subtitle = playing ? "Playing in background" : "Paused";
        }
        if (source != null && !source.trim().isEmpty()) {
            lastSource = source;
        }
        lastTitle = title;
        lastSubtitle = subtitle;
        lastShowTrackControls = showTrackControls;

        if (playing) {
            acquireWakeLock();
            if (sharedYoutubeManager != null && sharedYoutubeManager.hasPlayingSlots()) {
                requestMixAudioFocus();
            }
        } else {
            releaseWakeLock();
            abandonMixAudioFocus();
        }
        updateMediaSession(title, subtitle, playing);
        startServiceForeground(buildNotification(title, subtitle, playing, showTrackControls));

        return START_NOT_STICKY;
    }

    private void requestMixAudioFocus() {
        if (audioManager == null || hasAudioFocus) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build();
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(true)
                    .setOnAudioFocusChangeListener(focusChangeListener)
                    .build();
                int res = audioManager.requestAudioFocus(focusRequest);
                hasAudioFocus = res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            } else {
                @SuppressWarnings("deprecation")
                int res = audioManager.requestAudioFocus(
                    focusChangeListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
                );
                hasAudioFocus = res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            }
        } catch (Exception ignored) {
            // Safe fallback
        }
    }

    private void abandonMixAudioFocus() {
        if (audioManager == null || !hasAudioFocus) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                @SuppressWarnings("deprecation")
                int ignored = audioManager.abandonAudioFocus(focusChangeListener);
            }
        } catch (Exception ignored) {
            // Safe ignore
        }
        hasAudioFocus = false;
    }

    private void startServiceForeground(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (sharedYoutubeManager != null) {
            sharedYoutubeManager.stopAll();
        }
        stopPlaybackService();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        abandonMixAudioFocus();
        releaseWakeLock();
        if (mediaSession != null) {
            try {
                mediaSession.setActive(false);
                mediaSession.release();
            } catch (Exception ignored) {
                // Ignore session cleanup errors
            }
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void initMediaSession() {
        try {
            mediaSession = new MediaSession(this, "KansoMediaSession");
            mediaSession.setCallback(new MediaSession.Callback() {
                @Override
                public void onPlay() {
                    if (sharedYoutubeManager != null && sharedYoutubeManager.hasAnySlots()) {
                        sharedYoutubeManager.resumeAll();
                        requestMixAudioFocus();
                    }
                    ControlListener listener = controlListener;
                    if (listener != null) {
                        listener.onMediaControl("play", lastSource);
                    }
                    MainActivity.backgroundAudioActive = true;
                    acquireWakeLock();
                    updateMediaSession(lastTitle, lastSubtitle, true);
                    startServiceForeground(buildNotification(lastTitle, lastSubtitle, true, lastShowTrackControls));
                }

                @Override
                public void onPause() {
                    if (sharedYoutubeManager != null && sharedYoutubeManager.hasAnySlots()) {
                        sharedYoutubeManager.pauseAll();
                    }
                    ControlListener listener = controlListener;
                    if (listener != null) {
                        listener.onMediaControl("pause", lastSource);
                    }
                    if (lastShowTrackControls || (sharedYoutubeManager != null && sharedYoutubeManager.hasAnySlots())) {
                        MainActivity.backgroundAudioActive = false;
                        MainActivity.keepWebViewAwakeForMedia = false;
                        releaseWakeLock();
                        abandonMixAudioFocus();
                        updateMediaSession(lastTitle, "Paused", false);
                        startServiceForeground(buildNotification(lastTitle, "Paused", false, lastShowTrackControls));
                    } else {
                        stopPlaybackService();
                    }
                }

                @Override
                public void onSkipToNext() {
                    ControlListener listener = controlListener;
                    if (listener != null) {
                        listener.onMediaControl("next", lastSource);
                    }
                }

                @Override
                public void onSkipToPrevious() {
                    ControlListener listener = controlListener;
                    if (listener != null) {
                        listener.onMediaControl("previous", lastSource);
                    }
                }

                @Override
                public void onStop() {
                    if (sharedYoutubeManager != null && sharedYoutubeManager.hasAnySlots()) {
                        sharedYoutubeManager.stopAll();
                    }
                    ControlListener listener = controlListener;
                    if (listener != null) {
                        listener.onMediaControl("stop", lastSource);
                    }
                    stopPlaybackService();
                }
            });
            mediaSession.setActive(true);
        } catch (Exception ignored) {
            mediaSession = null;
        }
    }

    private void updateMediaSession(String title, String subtitle, boolean playing) {
        if (mediaSession == null) return;
        try {
            MediaMetadata metadata = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, subtitle)
                .build();
            mediaSession.setMetadata(metadata);

            int state = playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
            long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_STOP;
            if (lastShowTrackControls) {
                actions |= PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS;
            }
            PlaybackState playbackState = new PlaybackState.Builder()
                .setActions(actions)
                .setState(state, PlaybackState.PLAYBACK_POSITION_UNKNOWN, playing ? 1.0f : 0.0f)
                .build();
            mediaSession.setPlaybackState(playbackState);
            mediaSession.setActive(true);
        } catch (Exception ignored) {
            // Ignore session state errors
        }
    }

    private void stopPlaybackService() {
        MainActivity.backgroundAudioActive = false;
        MainActivity.keepWebViewAwakeForMedia = false;
        updateMediaSession(lastTitle, "Paused", false);
        abandonMixAudioFocus();
        releaseWakeLock();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    private void acquireWakeLock() {
        if (wakeLock != null && !wakeLock.isHeld()) {
            try {
                wakeLock.acquire();
            } catch (Exception ignored) {
                // Ignore wake lock failures on restricted OEMs
            }
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
                // Already released
            }
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;
            NotificationChannel existing = manager.getNotificationChannel(CHANNEL_ID);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Background Audio & Streams",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("Keeps active Audio tracks and Streamer mixes playing when Kanso is in the background.");
                channel.setShowBadge(false);
                channel.setSound(null, null);
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification(String title, String subtitle, boolean playing, boolean showTrackControls) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPendingIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent prevIntent = new Intent(this, KansoMediaPlaybackService.class);
        prevIntent.setAction(ACTION_NOTIFY_PREV);
        PendingIntent prevPendingIntent = PendingIntent.getService(
            this,
            3,
            prevIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent playPauseIntent = new Intent(this, KansoMediaPlaybackService.class);
        playPauseIntent.setAction(playing ? ACTION_NOTIFY_PAUSE : ACTION_NOTIFY_PLAY);
        PendingIntent playPausePendingIntent = PendingIntent.getService(
            this,
            1,
            playPauseIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent nextIntent = new Intent(this, KansoMediaPlaybackService.class);
        nextIntent.setAction(ACTION_NOTIFY_NEXT);
        PendingIntent nextPendingIntent = PendingIntent.getService(
            this,
            4,
            nextIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, KansoMediaPlaybackService.class);
        stopIntent.setAction(ACTION_NOTIFY_STOP);
        PendingIntent stopPendingIntent = PendingIntent.getService(
            this,
            2,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        int iconRes = getResources().getIdentifier("ic_kanso_media", "drawable", getPackageName());
        if (iconRes == 0) {
            iconRes = android.R.drawable.ic_media_play;
        }

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        Notification.Action playPauseAction = new Notification.Action.Builder(
            Icon.createWithResource(this, playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play),
            playing ? "Pause" : "Play",
            playPausePendingIntent
        ).build();

        Notification.Action stopAction = new Notification.Action.Builder(
            Icon.createWithResource(this, android.R.drawable.ic_menu_close_clear_cancel),
            "Stop",
            stopPendingIntent
        ).build();

        builder
            .setSmallIcon(iconRes)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setOngoing(playing)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setContentIntent(openPendingIntent);

        if (showTrackControls) {
            Notification.Action prevAction = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_media_previous),
                "Previous",
                prevPendingIntent
            ).build();
            Notification.Action nextAction = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_media_next),
                "Next",
                nextPendingIntent
            ).build();

            builder
                .addAction(prevAction)
                .addAction(playPauseAction)
                .addAction(nextAction)
                .addAction(stopAction);

            if (mediaSession != null) {
                builder.setStyle(
                    new Notification.MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2)
                );
            }
        } else {
            builder
                .addAction(playPauseAction)
                .addAction(stopAction);

            if (mediaSession != null) {
                builder.setStyle(
                    new Notification.MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1)
                );
            }
        }

        return builder.build();
    }
}
