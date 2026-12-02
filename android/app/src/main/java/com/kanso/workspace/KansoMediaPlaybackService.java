package com.kanso.workspace;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import androidx.annotation.Nullable;
import java.text.DateFormat;
import java.util.Date;

public class KansoMediaPlaybackService extends Service {

    public static final String CHANNEL_ID = "kanso_streamer_media";
    public static final int NOTIFICATION_ID = 4207;

    public static final String PREFS_NAME = "kanso_media_prefs";
    private static final String KEY_NOTICE_REASON = "notice_reason";
    private static final String KEY_NOTICE_SOURCE = "notice_source";
    private static final String KEY_NOTICE_TITLE = "notice_title";
    private static final String KEY_NOTICE_TS = "notice_ts";

    public static final String ACTION_START_OR_UPDATE = "com.kanso.workspace.MEDIA_START_OR_UPDATE";
    public static final String ACTION_STOP_SERVICE = "com.kanso.workspace.MEDIA_STOP_SERVICE";
    public static final String ACTION_NOTIFY_PLAY = "com.kanso.workspace.MEDIA_NOTIFY_PLAY";
    public static final String ACTION_NOTIFY_PAUSE = "com.kanso.workspace.MEDIA_NOTIFY_PAUSE";
    public static final String ACTION_NOTIFY_NEXT = "com.kanso.workspace.MEDIA_NOTIFY_NEXT";
    public static final String ACTION_NOTIFY_PREV = "com.kanso.workspace.MEDIA_NOTIFY_PREV";
    public static final String ACTION_NOTIFY_STOP = "com.kanso.workspace.MEDIA_NOTIFY_STOP";
    public static final String ACTION_SET_SLEEP_TIMER = "com.kanso.workspace.MEDIA_SET_SLEEP_TIMER";
    public static final String ACTION_CANCEL_SLEEP_TIMER = "com.kanso.workspace.MEDIA_CANCEL_SLEEP_TIMER";
    public static final String ACTION_REPORT_PAUSE_NOTICE = "com.kanso.workspace.MEDIA_REPORT_PAUSE_NOTICE";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SUBTITLE = "subtitle";
    public static final String EXTRA_PLAYING = "playing";
    public static final String EXTRA_SHOW_TRACK_CONTROLS = "showTrackControls";
    public static final String EXTRA_SOURCE = "source";
    public static final String EXTRA_DURATION_SECONDS = "durationSeconds";
    public static final String EXTRA_REASON = "reason";

    public interface ControlListener {
        void onMediaControl(String action, String source);
    }

    public interface SleepTimerListener {
        void onSleepTimerState(String source, int remainingSeconds, boolean active);
        void onSleepTimerEnded(String source);
    }

    public interface OvernightNoticeListener {
        void onOvernightPauseNotice(String reason, String source, String title, long timestamp);
    }

    public static class OvernightNotice {
        public final String reason;
        public final String source;
        public final String title;
        public final long timestamp;

        public OvernightNotice(String reason, String source, String title, long timestamp) {
            this.reason = reason;
            this.source = source;
            this.title = title;
            this.timestamp = timestamp;
        }
    }

    private static volatile ControlListener controlListener;
    private static volatile SleepTimerListener sleepTimerListener;
    private static volatile OvernightNoticeListener overnightNoticeListener;

    public static void setControlListener(ControlListener listener) {
        controlListener = listener;
    }

    public static void setSleepTimerListener(SleepTimerListener listener) {
        sleepTimerListener = listener;
    }

    public static void setOvernightNoticeListener(OvernightNoticeListener listener) {
        overnightNoticeListener = listener;
    }

    public static void saveOvernightNotice(Context ctx, String reason, String source, String title, long timestamp) {
        if (ctx == null) return;
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_NOTICE_REASON, reason)
            .putString(KEY_NOTICE_SOURCE, source)
            .putString(KEY_NOTICE_TITLE, title)
            .putLong(KEY_NOTICE_TS, timestamp)
            .apply();
    }

    @Nullable
    public static OvernightNotice getOvernightNotice(Context ctx) {
        if (ctx == null) return null;
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String reason = prefs.getString(KEY_NOTICE_REASON, null);
        if (reason == null || reason.isEmpty()) return null;
        String source = prefs.getString(KEY_NOTICE_SOURCE, "streamer");
        String title = prefs.getString(KEY_NOTICE_TITLE, "Kanso Media");
        long ts = prefs.getLong(KEY_NOTICE_TS, 0L);
        return new OvernightNotice(reason, source, title, ts);
    }

    public static void clearOvernightNotice(Context ctx) {
        if (ctx == null) return;
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_NOTICE_REASON)
            .remove(KEY_NOTICE_SOURCE)
            .remove(KEY_NOTICE_TITLE)
            .remove(KEY_NOTICE_TS)
            .apply();
    }

    private PowerManager.WakeLock wakeLock;
    private MediaSession mediaSession;
    private String lastTitle = "Kanso Media";
    private String lastSubtitle = "Playing in background";
    private String lastSource = "streamer";
    private boolean lastShowTrackControls = false;

    private final Handler sleepHandler = new Handler(Looper.getMainLooper());
    private long sleepDeadlineElapsedMs = 0L;
    private boolean sleepTimerActive = false;
    private String sleepTimerSource = "streamer";

    private final Runnable sleepTickRunnable = new Runnable() {
        @Override
        public void run() {
            if (!sleepTimerActive) return;
            long remainingMs = sleepDeadlineElapsedMs - SystemClock.elapsedRealtime();
            if (remainingMs <= 0L) {
                handleNativeSleepTimerEnded();
                return;
            }
            int remainingSec = (int) Math.ceil(remainingMs / 1000.0);
            SleepTimerListener sl = sleepTimerListener;
            if (sl != null && (!MainActivity.isAppBackgrounded || remainingSec <= 16)) {
                sl.onSleepTimerState(sleepTimerSource, remainingSec, true);
            }
            long nextDelay = MainActivity.isAppBackgrounded && remainingSec > 20 ? 5000L : 1000L;
            if (MainActivity.isAppBackgrounded && remainingMs > 20_000L && remainingMs - nextDelay < 18_000L) {
                nextDelay = Math.max(500L, remainingMs - 18_000L);
            }
            sleepHandler.postDelayed(this, nextDelay);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        ensureNotificationChannel();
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
            cancelSleepTimerInternal(false);
            stopPlaybackService();
            return START_NOT_STICKY;
        }

        if (ACTION_SET_SLEEP_TIMER.equals(action)) {
            int durationSeconds = intent != null ? intent.getIntExtra(EXTRA_DURATION_SECONDS, 0) : 0;
            String source = intent != null ? intent.getStringExtra(EXTRA_SOURCE) : null;
            String title = intent != null ? intent.getStringExtra(EXTRA_TITLE) : null;
            if (source != null && !source.trim().isEmpty()) {
                sleepTimerSource = source;
                lastSource = source;
            }
            if (title != null && !title.trim().isEmpty()) {
                lastTitle = title;
            }
            if (durationSeconds > 0) {
                startSleepTimerInternal(durationSeconds);
            } else {
                cancelSleepTimerInternal(true);
            }
            return START_NOT_STICKY;
        }

        if (ACTION_CANCEL_SLEEP_TIMER.equals(action)) {
            cancelSleepTimerInternal(true);
            return START_NOT_STICKY;
        }

        if (ACTION_REPORT_PAUSE_NOTICE.equals(action)) {
            String reason = intent != null ? intent.getStringExtra(EXTRA_REASON) : "recovery_halted";
            String source = intent != null ? intent.getStringExtra(EXTRA_SOURCE) : lastSource;
            String title = intent != null ? intent.getStringExtra(EXTRA_TITLE) : lastTitle;
            if (source == null || source.isEmpty()) source = "streamer";
            if (title == null || title.isEmpty()) title = lastTitle;
            lastSource = source;
            lastTitle = title;
            applyPausedWithNotice(reason != null ? reason : "recovery_halted", source, title);
            return START_NOT_STICKY;
        }

        if (ACTION_NOTIFY_PLAY.equals(action)) {
            clearOvernightNotice(this);
            ControlListener listener = controlListener;
            if (listener != null) {
                listener.onMediaControl("play", lastSource);
            }
            MainActivity.backgroundAudioActive = true;
            MainActivity.backgroundVideoSpoofActive = !"audio".equals(lastSource);
            acquireWakeLock();
            updateMediaSession(lastTitle, lastSubtitle, true);
            startServiceForeground(buildNotification(lastTitle, lastSubtitle, true, lastShowTrackControls));
            return START_NOT_STICKY;
        }

        if (ACTION_NOTIFY_PAUSE.equals(action)) {
            ControlListener listener = controlListener;
            if (listener != null) {
                listener.onMediaControl("pause", lastSource);
            }
            MainActivity.backgroundAudioActive = false;
            MainActivity.backgroundVideoSpoofActive = false;
            if (lastShowTrackControls) {
                releaseWakeLock();
                updateMediaSession(lastTitle, "Paused", false);
                startServiceForeground(buildNotification(lastTitle, "Paused", false, true));
            } else {
                cancelSleepTimerInternal(false);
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
            ControlListener listener = controlListener;
            if (listener != null) {
                listener.onMediaControl("stop", lastSource);
            }
            cancelSleepTimerInternal(false);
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
            clearOvernightNotice(this);
            acquireWakeLock();
        } else {
            releaseWakeLock();
        }
        updateMediaSession(title, subtitle, playing);
        startServiceForeground(buildNotification(title, subtitle, playing, showTrackControls));

        return START_NOT_STICKY;
    }

    private void startSleepTimerInternal(int durationSeconds) {
        sleepHandler.removeCallbacks(sleepTickRunnable);
        sleepDeadlineElapsedMs = SystemClock.elapsedRealtime() + (durationSeconds * 1000L);
        sleepTimerActive = true;
        SleepTimerListener sl = sleepTimerListener;
        if (sl != null) {
            sl.onSleepTimerState(sleepTimerSource, durationSeconds, true);
        }
        sleepHandler.postDelayed(sleepTickRunnable, 1000L);
    }

    private void cancelSleepTimerInternal(boolean notifyJs) {
        sleepHandler.removeCallbacks(sleepTickRunnable);
        boolean wasActive = sleepTimerActive;
        sleepTimerActive = false;
        sleepDeadlineElapsedMs = 0L;
        if (notifyJs && wasActive) {
            SleepTimerListener sl = sleepTimerListener;
            if (sl != null) {
                sl.onSleepTimerState(sleepTimerSource, 0, false);
            }
        }
    }

    private void handleNativeSleepTimerEnded() {
        sleepHandler.removeCallbacks(sleepTickRunnable);
        sleepTimerActive = false;
        sleepDeadlineElapsedMs = 0L;

        SleepTimerListener sl = sleepTimerListener;
        if (sl != null) {
            sl.onSleepTimerEnded(sleepTimerSource);
        }
        ControlListener cl = controlListener;
        if (cl != null) {
            cl.onMediaControl("pause", sleepTimerSource);
        }

        applyPausedWithNotice("sleep_timer", sleepTimerSource, lastTitle);
    }

    private void applyPausedWithNotice(String reason, String source, String title) {
        long now = System.currentTimeMillis();
        MainActivity.backgroundAudioActive = false;
        MainActivity.backgroundVideoSpoofActive = false;
        releaseWakeLock();

        saveOvernightNotice(this, reason, source, title, now);
        OvernightNoticeListener nl = overnightNoticeListener;
        if (nl != null) {
            nl.onOvernightPauseNotice(reason, source, title, now);
        }

        String formattedTime = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(now));
        String reasonSubtitle = "sleep_timer".equals(reason)
            ? "Paused · Sleep timer ended at " + formattedTime
            : "Paused · Background stream stopped at " + formattedTime;

        lastSubtitle = reasonSubtitle;
        updateMediaSession(title, reasonSubtitle, false);
        startServiceForeground(buildNotification(title, reasonSubtitle, false, lastShowTrackControls));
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
        cancelSleepTimerInternal(false);
        stopPlaybackService();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        sleepHandler.removeCallbacks(sleepTickRunnable);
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
                    clearOvernightNotice(KansoMediaPlaybackService.this);
                    ControlListener listener = controlListener;
                    if (listener != null) {
                        listener.onMediaControl("play", lastSource);
                    }
                    MainActivity.backgroundAudioActive = true;
                    MainActivity.backgroundVideoSpoofActive = !"audio".equals(lastSource);
                    acquireWakeLock();
                    updateMediaSession(lastTitle, lastSubtitle, true);
                    startServiceForeground(buildNotification(lastTitle, lastSubtitle, true, lastShowTrackControls));
                }

                @Override
                public void onPause() {
                    ControlListener listener = controlListener;
                    if (listener != null) {
                        listener.onMediaControl("pause", lastSource);
                    }
                    MainActivity.backgroundAudioActive = false;
                    MainActivity.backgroundVideoSpoofActive = false;
                    if (lastShowTrackControls) {
                        releaseWakeLock();
                        updateMediaSession(lastTitle, "Paused", false);
                        startServiceForeground(buildNotification(lastTitle, "Paused", false, true));
                    } else {
                        cancelSleepTimerInternal(false);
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
                    ControlListener listener = controlListener;
                    if (listener != null) {
                        listener.onMediaControl("stop", lastSource);
                    }
                    cancelSleepTimerInternal(false);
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
        MainActivity.backgroundVideoSpoofActive = false;
        updateMediaSession(lastTitle, "Paused", false);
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
