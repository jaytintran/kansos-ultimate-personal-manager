package com.kanso.workspace;

import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.common.Player;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONObject;

public class KansoYouTubeAudioManager {

    public static final int MAX_CONCURRENT_SLOTS = 6;

    public interface EventListener {
        void onSlotStateChanged(
            String slotId,
            int playerState,
            double currentTime,
            double duration,
            int completedLoops,
            boolean loopDone,
            String error
        );

        void onSlotProgress(String slotId, double currentTime, double duration);

        void onActivePlaybackChanged(boolean anyPlaying, int playingCount);
    }

    public static final class SlotEntry {
        final String slotId;
        final String videoId;
        final String title;
        final String channel;
        final ExoPlayer player;
        float volume = 1.0f;
        boolean muted = false;
        float playbackRate = 1.0f;
        String loopMode = "infinite";
        int loopCount = 1;
        int completedLoops = 0;
        boolean loopDone = false;
        boolean wantPlay = false;
        int playerState = -1; // Matches YouTube IFrame API: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering
        double lastPositionSec = 0.0;
        double durationSec = 0.0;
        String lastError = null;
        boolean wasPausedByFocus = false;

        SlotEntry(String slotId, String videoId, String title, String channel, ExoPlayer player) {
            this.slotId = slotId;
            this.videoId = videoId;
            this.title = title;
            this.channel = channel;
            this.player = player;
        }
    }

    private final Context appContext;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Map<String, SlotEntry> slots = new HashMap<>();
    private final List<String> pausedOrder = new ArrayList<>();
    private volatile EventListener listener;
    private float mixFadeMultiplier = 1.0f;
    private boolean progressTickerRunning = false;

    private final Runnable progressTicker = new Runnable() {
        @Override
        public void run() {
            boolean anyPlaying = false;
            for (SlotEntry entry : slots.values()) {
                if (entry.player.getPlayWhenReady() || entry.playerState == 1 || entry.playerState == 3) {
                    anyPlaying = true;
                    updateEntryPosition(entry);
                    if (!MainActivity.isAppBackgrounded && listener != null) {
                        listener.onSlotProgress(entry.slotId, entry.lastPositionSec, entry.durationSec);
                    }
                }
            }
            if (anyPlaying && !slots.isEmpty()) {
                mainHandler.postDelayed(this, 1000L);
            } else {
                progressTickerRunning = false;
            }
        }
    };

    public KansoYouTubeAudioManager(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public void setEventListener(EventListener listener) {
        this.listener = listener;
    }

    public void setMixFadeMultiplier(float multiplier) {
        final float clamped = Math.max(0f, Math.min(1f, multiplier));
        runOnMain(() -> {
            mixFadeMultiplier = clamped;
            for (SlotEntry entry : slots.values()) {
                applyEntryAudio(entry);
            }
        });
    }

    public boolean hasPlayingSlots() {
        for (SlotEntry entry : slots.values()) {
            if (entry.wantPlay || entry.playerState == 1 || entry.playerState == 3) {
                return true;
            }
        }
        return false;
    }

    public boolean hasAnySlots() {
        return !slots.isEmpty();
    }

    public void playSlot(
        String slotId,
        String videoId,
        String title,
        String channel,
        String streamUrl,
        String mimeType,
        String userAgent,
        double startSeconds,
        float volume,
        boolean muted,
        float playbackRate,
        String loopMode,
        int loopCount,
        long knownDurationSeconds
    ) {
        runOnMain(() -> {
            SlotEntry existing = slots.get(slotId);
            if (existing != null && !existing.videoId.equals(videoId)) {
                removeSlotInternal(slotId);
                existing = null;
            }

            if (existing == null && slots.size() >= MAX_CONCURRENT_SLOTS) {
                // Reclaim a paused slot first so up to 6 active streams stay supported cleanly
                String evictId = null;
                for (SlotEntry candidate : slots.values()) {
                    if (!candidate.wantPlay && candidate.playerState != 1 && candidate.playerState != 3) {
                        evictId = candidate.slotId;
                        break;
                    }
                }
                if (evictId != null) {
                    removeSlotInternal(evictId);
                } else {
                    if (listener != null) {
                        listener.onSlotStateChanged(
                            slotId,
                            2,
                            startSeconds,
                            knownDurationSeconds,
                            0,
                            false,
                            "Maximum 6 concurrent native audio streams reached"
                        );
                    }
                    return;
                }
            }

            if (existing != null) {
                existing.volume = clampVolume(volume);
                existing.muted = muted;
                existing.playbackRate = clampRate(playbackRate);
                existing.loopMode = "count".equals(loopMode) ? "count" : "infinite";
                existing.loopCount = Math.max(1, loopCount);
                existing.loopDone = false;
                existing.wantPlay = true;
                existing.lastError = null;
                if (knownDurationSeconds > 0 && existing.durationSec <= 0) {
                    existing.durationSec = knownDurationSeconds;
                }
                applyEntryAudio(existing);
                if (startSeconds >= 0) {
                    long seekMs = (long) (startSeconds * 1000.0);
                    existing.player.seekTo(seekMs);
                    existing.lastPositionSec = startSeconds;
                }
                if (existing.player.getPlaybackState() == Player.STATE_IDLE) {
                    MediaItem item = buildMediaItem(streamUrl, mimeType);
                    existing.player.setMediaItem(item);
                    existing.player.prepare();
                }
                existing.player.setPlayWhenReady(true);
                existing.playerState = existing.player.getPlaybackState() == Player.STATE_READY ? 1 : 3;
                emitState(existing);
                ensureTickerRunning();
                notifyActiveChanged();
                return;
            }

            DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(8000)
                .setReadTimeoutMs(15000);
            if (userAgent != null && !userAgent.trim().isEmpty()) {
                httpFactory.setUserAgent(userAgent);
            }

            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                .build();

            ExoPlayer player = new ExoPlayer.Builder(appContext)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(httpFactory))
                .setAudioAttributes(attrs, false) // Service manages mix-level audio focus
                .setWakeMode(C.WAKE_MODE_NETWORK)
                .build();

            SlotEntry entry = new SlotEntry(slotId, videoId, title, channel, player);
            entry.volume = clampVolume(volume);
            entry.muted = muted;
            entry.playbackRate = clampRate(playbackRate);
            entry.loopMode = "count".equals(loopMode) ? "count" : "infinite";
            entry.loopCount = Math.max(1, loopCount);
            entry.wantPlay = true;
            entry.durationSec = Math.max(0.0, (double) knownDurationSeconds);
            entry.lastPositionSec = Math.max(0.0, startSeconds);
            entry.playerState = 3;

            player.addListener(new Player.Listener() {
                @Override
                public void onPlaybackStateChanged(int playbackState) {
                    updateEntryPosition(entry);
                    if (playbackState == Player.STATE_BUFFERING) {
                        if (entry.wantPlay) {
                            entry.playerState = 3;
                            emitState(entry);
                            notifyActiveChanged();
                        }
                    } else if (playbackState == Player.STATE_READY) {
                        if (entry.wantPlay && player.getPlayWhenReady()) {
                            entry.playerState = 1;
                        } else {
                            entry.playerState = 2;
                        }
                        emitState(entry);
                        notifyActiveChanged();
                    } else if (playbackState == Player.STATE_ENDED) {
                        entry.completedLoops += 1;
                        if ("infinite".equals(entry.loopMode) || entry.completedLoops < entry.loopCount) {
                            entry.loopDone = false;
                            entry.wantPlay = true;
                            player.seekTo(0L);
                            player.setPlayWhenReady(true);
                            entry.lastPositionSec = 0.0;
                            entry.playerState = 1;
                            emitState(entry);
                            ensureTickerRunning();
                        } else {
                            entry.loopDone = true;
                            entry.wantPlay = false;
                            player.setPlayWhenReady(false);
                            entry.playerState = 0;
                            emitState(entry);
                            notifyActiveChanged();
                        }
                    }
                }

                @Override
                public void onIsPlayingChanged(boolean isPlaying) {
                    updateEntryPosition(entry);
                    if (isPlaying) {
                        entry.playerState = 1;
                        emitState(entry);
                        ensureTickerRunning();
                    } else if (entry.player.getPlaybackState() == Player.STATE_READY && !entry.wantPlay) {
                        entry.playerState = 2;
                        emitState(entry);
                    }
                    notifyActiveChanged();
                }

                @Override
                public void onPlayerError(@NonNull PlaybackException error) {
                    updateEntryPosition(entry);
                    entry.wantPlay = false;
                    entry.playerState = 2;
                    entry.lastError = error.getMessage() != null ? error.getMessage() : "Playback error";
                    YouTubeAudioExtractor.invalidateCache(entry.videoId);
                    emitState(entry);
                    notifyActiveChanged();
                }
            });

            slots.put(slotId, entry);
            applyEntryAudio(entry);
            MediaItem mediaItem = buildMediaItem(streamUrl, mimeType);
            if (startSeconds > 0.5) {
                player.setMediaItem(mediaItem, (long) (startSeconds * 1000.0));
            } else {
                player.setMediaItem(mediaItem);
            }
            player.prepare();
            player.setPlayWhenReady(true);
            emitState(entry);
            ensureTickerRunning();
            notifyActiveChanged();
        });
    }

    public void pauseSlot(String slotId) {
        runOnMain(() -> {
            SlotEntry entry = slots.get(slotId);
            if (entry == null) return;
            updateEntryPosition(entry);
            entry.wantPlay = false;
            entry.wasPausedByFocus = false;
            entry.player.setPlayWhenReady(false);
            entry.playerState = 2;
            emitState(entry);
            notifyActiveChanged();
        });
    }

    public void seekSlot(String slotId, double seconds) {
        runOnMain(() -> {
            SlotEntry entry = slots.get(slotId);
            if (entry == null) return;
            double safeSec = Math.max(0.0, seconds);
            entry.player.seekTo((long) (safeSec * 1000.0));
            entry.lastPositionSec = safeSec;
            entry.loopDone = false;
            emitState(entry);
        });
    }

    public void updateSlotAudio(
        String slotId,
        float volume,
        boolean muted,
        float playbackRate,
        String loopMode,
        int loopCount
    ) {
        runOnMain(() -> {
            SlotEntry entry = slots.get(slotId);
            if (entry == null) return;
            entry.volume = clampVolume(volume);
            entry.muted = muted;
            entry.playbackRate = clampRate(playbackRate);
            if (loopMode != null) {
                entry.loopMode = "count".equals(loopMode) ? "count" : "infinite";
            }
            if (loopCount >= 1) {
                entry.loopCount = loopCount;
            }
            if ("infinite".equals(entry.loopMode) || entry.completedLoops < entry.loopCount) {
                entry.loopDone = false;
            }
            applyEntryAudio(entry);
        });
    }

    public void resetSlotLoops(String slotId, boolean restartPlayback) {
        runOnMain(() -> {
            SlotEntry entry = slots.get(slotId);
            if (entry == null) return;
            entry.completedLoops = 0;
            entry.loopDone = false;
            entry.player.seekTo(0L);
            entry.lastPositionSec = 0.0;
            if (restartPlayback) {
                entry.wantPlay = true;
                entry.player.setPlayWhenReady(true);
                entry.playerState = 1;
                ensureTickerRunning();
            }
            emitState(entry);
            notifyActiveChanged();
        });
    }

    public void pauseAll() {
        runOnMain(() -> {
            List<String> currentlyPlaying = new ArrayList<>();
            for (SlotEntry entry : slots.values()) {
                if (entry.wantPlay || entry.playerState == 1 || entry.playerState == 3) {
                    currentlyPlaying.add(entry.slotId);
                }
                updateEntryPosition(entry);
                entry.wantPlay = false;
                entry.wasPausedByFocus = false;
                entry.player.setPlayWhenReady(false);
                entry.playerState = 2;
                emitState(entry);
            }
            if (!currentlyPlaying.isEmpty()) {
                pausedOrder.clear();
                pausedOrder.addAll(currentlyPlaying);
            }
            notifyActiveChanged();
        });
    }

    public void resumeAll() {
        runOnMain(() -> {
            List<SlotEntry> targets = new ArrayList<>();
            for (String id : pausedOrder) {
                SlotEntry entry = slots.get(id);
                if (entry != null) targets.add(entry);
            }
            if (targets.isEmpty()) {
                targets.addAll(slots.values());
            }
            for (SlotEntry entry : targets) {
                if ("count".equals(entry.loopMode) && entry.completedLoops >= entry.loopCount) {
                    entry.completedLoops = 0;
                    entry.loopDone = false;
                    entry.player.seekTo(0L);
                    entry.lastPositionSec = 0.0;
                }
                entry.wantPlay = true;
                applyEntryAudio(entry);
                entry.player.setPlayWhenReady(true);
                entry.playerState = entry.player.getPlaybackState() == Player.STATE_READY ? 1 : 3;
                emitState(entry);
            }
            ensureTickerRunning();
            notifyActiveChanged();
        });
    }

    public void pauseAllForFocusLoss() {
        runOnMain(() -> {
            for (SlotEntry entry : slots.values()) {
                if (entry.wantPlay || entry.playerState == 1 || entry.playerState == 3) {
                    entry.wasPausedByFocus = true;
                    updateEntryPosition(entry);
                    entry.wantPlay = false;
                    entry.player.setPlayWhenReady(false);
                    entry.playerState = 2;
                    emitState(entry);
                }
            }
            notifyActiveChanged();
        });
    }

    public void resumeFocusPausedSlots() {
        runOnMain(() -> {
            for (SlotEntry entry : slots.values()) {
                if (entry.wasPausedByFocus) {
                    entry.wasPausedByFocus = false;
                    entry.wantPlay = true;
                    applyEntryAudio(entry);
                    entry.player.setPlayWhenReady(true);
                    entry.playerState = 1;
                    emitState(entry);
                }
            }
            ensureTickerRunning();
            notifyActiveChanged();
        });
    }

    public void removeSlot(String slotId) {
        runOnMain(() -> {
            removeSlotInternal(slotId);
            notifyActiveChanged();
        });
    }

    public void stopAll() {
        runOnMain(() -> {
            pausedOrder.clear();
            List<String> ids = new ArrayList<>(slots.keySet());
            for (String id : ids) {
                removeSlotInternal(id);
            }
            mixFadeMultiplier = 1.0f;
            notifyActiveChanged();
        });
    }

    public Map<String, JSONObject> getStatesSnapshotSync() {
        final Map<String, JSONObject> result = new HashMap<>();
        if (Looper.myLooper() == Looper.getMainLooper()) {
            collectSnapshot(result);
            return result;
        }
        final Object lock = new Object();
        final boolean[] done = new boolean[] { false };
        mainHandler.post(() -> {
            try {
                collectSnapshot(result);
            } finally {
                synchronized (lock) {
                    done[0] = true;
                    lock.notifyAll();
                }
            }
        });
        synchronized (lock) {
            long deadline = System.currentTimeMillis() + 1500L;
            while (!done[0] && System.currentTimeMillis() < deadline) {
                try {
                    lock.wait(250L);
                } catch (InterruptedException ignored) {
                    break;
                }
            }
        }
        return result;
    }

    private void collectSnapshot(Map<String, JSONObject> out) {
        for (SlotEntry entry : slots.values()) {
            updateEntryPosition(entry);
            try {
                JSONObject obj = new JSONObject();
                obj.put("slotId", entry.slotId);
                obj.put("videoId", entry.videoId);
                obj.put("playerState", entry.playerState);
                obj.put("currentTime", entry.lastPositionSec);
                obj.put("duration", entry.durationSec);
                obj.put("completedLoops", entry.completedLoops);
                obj.put("loopDone", entry.loopDone);
                if (entry.lastError != null) {
                    obj.put("error", entry.lastError);
                }
                out.put(entry.slotId, obj);
            } catch (Exception ignored) {
                // Ignore JSON assembly errors
            }
        }
    }

    private void removeSlotInternal(String slotId) {
        SlotEntry removed = slots.remove(slotId);
        pausedOrder.remove(slotId);
        if (removed != null) {
            try {
                removed.player.stop();
                removed.player.release();
            } catch (Exception ignored) {
                // Safe release
            }
        }
    }

    private MediaItem buildMediaItem(String url, String mimeType) {
        MediaItem.Builder builder = new MediaItem.Builder().setUri(Uri.parse(url));
        if (mimeType != null && !mimeType.isEmpty()) {
            builder.setMimeType(mimeType);
        }
        return builder.build();
    }

    private void applyEntryAudio(SlotEntry entry) {
        float vol = entry.muted ? 0f : clampVolume(entry.volume) * mixFadeMultiplier;
        entry.player.setVolume(vol);
        PlaybackParameters current = entry.player.getPlaybackParameters();
        if (Math.abs(current.speed - entry.playbackRate) > 0.005f) {
            entry.player.setPlaybackParameters(new PlaybackParameters(entry.playbackRate));
        }
    }

    private void updateEntryPosition(SlotEntry entry) {
        long posMs = entry.player.getCurrentPosition();
        if (posMs >= 0L) {
            entry.lastPositionSec = posMs / 1000.0;
        }
        long durMs = entry.player.getDuration();
        if (durMs != C.TIME_UNSET && durMs > 0L) {
            entry.durationSec = durMs / 1000.0;
        }
    }

    private void emitState(SlotEntry entry) {
        if (listener == null) return;
        listener.onSlotStateChanged(
            entry.slotId,
            entry.playerState,
            entry.lastPositionSec,
            entry.durationSec,
            entry.completedLoops,
            entry.loopDone,
            entry.lastError
        );
    }

    private void notifyActiveChanged() {
        if (listener == null) return;
        int playingCount = 0;
        for (SlotEntry entry : slots.values()) {
            if (entry.wantPlay || entry.playerState == 1 || entry.playerState == 3) {
                playingCount++;
            }
        }
        listener.onActivePlaybackChanged(playingCount > 0, playingCount);
    }

    private void ensureTickerRunning() {
        if (!progressTickerRunning) {
            progressTickerRunning = true;
            mainHandler.postDelayed(progressTicker, 1000L);
        }
    }

    private void runOnMain(Runnable r) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            r.run();
        } else {
            mainHandler.post(r);
        }
    }

    private static float clampVolume(float v) {
        return Math.max(0f, Math.min(1f, v));
    }

    private static float clampRate(float r) {
        return Math.max(0.25f, Math.min(3.0f, r));
    }
}
