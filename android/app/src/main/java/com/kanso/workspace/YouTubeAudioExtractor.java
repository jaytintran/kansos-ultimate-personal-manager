package com.kanso.workspace;

import android.net.Uri;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

public class YouTubeAudioExtractor {

    public static final class ResolvedAudio {
        public final String videoId;
        public final String url;
        public final String mimeType;
        public final String userAgent;
        public final boolean isHls;
        public final long durationSeconds;
        public final long expiresAtMs;

        public ResolvedAudio(
            String videoId,
            String url,
            String mimeType,
            String userAgent,
            boolean isHls,
            long durationSeconds,
            long expiresAtMs
        ) {
            this.videoId = videoId;
            this.url = url;
            this.mimeType = mimeType;
            this.userAgent = userAgent;
            this.isHls = isHls;
            this.durationSeconds = durationSeconds;
            this.expiresAtMs = expiresAtMs;
        }
    }

    private static final class ClientProfile {
        final String clientName;
        final String clientVersion;
        final int androidSdkVersion;
        final String deviceModel;
        final String osName;
        final String osVersion;
        final String userAgent;
        final String clientIdHeader;

        ClientProfile(
            String clientName,
            String clientVersion,
            int androidSdkVersion,
            String deviceModel,
            String osName,
            String osVersion,
            String userAgent,
            String clientIdHeader
        ) {
            this.clientName = clientName;
            this.clientVersion = clientVersion;
            this.androidSdkVersion = androidSdkVersion;
            this.deviceModel = deviceModel;
            this.osName = osName;
            this.osVersion = osVersion;
            this.userAgent = userAgent;
            this.clientIdHeader = clientIdHeader;
        }
    }

    private static final ClientProfile[] PROFILES = new ClientProfile[] {
        new ClientProfile(
            "ANDROID_VR",
            "1.60.19",
            32,
            "Quest 3",
            "Android",
            "12L",
            "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
            "28"
        ),
        new ClientProfile(
            "IOS",
            "20.10.4",
            0,
            "iPhone16,2",
            "iOS",
            "18.3.2.22D82",
            "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
            "5"
        ),
        new ClientProfile(
            "ANDROID",
            "20.10.38",
            35,
            "Pixel 8",
            "Android",
            "15",
            "com.google.android.youtube/20.10.38 (Linux; U; Android 15) gzip",
            "3"
        )
    };

    private static final Map<String, ResolvedAudio> CACHE = Collections.synchronizedMap(
        new LinkedHashMap<String, ResolvedAudio>(64, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, ResolvedAudio> eldest) {
                return size() > 64;
            }
        }
    );

    public static void invalidateCache(String videoId) {
        if (videoId != null) {
            CACHE.remove(videoId);
        }
    }

    public static ResolvedAudio resolve(String videoId) throws Exception {
        if (videoId == null || !videoId.matches("^[a-zA-Z0-9_-]{11}$")) {
            throw new IllegalArgumentException("Invalid YouTube video ID");
        }

        ResolvedAudio cached = CACHE.get(videoId);
        long now = System.currentTimeMillis();
        if (cached != null && now < cached.expiresAtMs - 120_000L) {
            return cached;
        }

        Exception lastErr = null;
        for (ClientProfile profile : PROFILES) {
            try {
                ResolvedAudio resolved = fetchWithProfile(videoId, profile);
                if (resolved != null) {
                    CACHE.put(videoId, resolved);
                    return resolved;
                }
            } catch (Exception e) {
                lastErr = e;
            }
        }

        if (lastErr != null) {
            throw lastErr;
        }
        throw new IllegalStateException("No playable YouTube audio stream found");
    }

    private static ResolvedAudio fetchWithProfile(String videoId, ClientProfile profile) throws Exception {
        JSONObject clientObj = new JSONObject();
        clientObj.put("clientName", profile.clientName);
        clientObj.put("clientVersion", profile.clientVersion);
        clientObj.put("hl", "en");
        clientObj.put("gl", "US");
        if (profile.androidSdkVersion > 0) {
            clientObj.put("androidSdkVersion", profile.androidSdkVersion);
        }
        if (profile.deviceModel != null) {
            clientObj.put("deviceModel", profile.deviceModel);
        }
        if (profile.osName != null) {
            clientObj.put("osName", profile.osName);
        }
        if (profile.osVersion != null) {
            clientObj.put("osVersion", profile.osVersion);
        }

        JSONObject contextObj = new JSONObject();
        contextObj.put("client", clientObj);

        JSONObject body = new JSONObject();
        body.put("videoId", videoId);
        body.put("context", contextObj);
        body.put("contentCheckOk", true);
        body.put("racyCheckOk", true);

        URL url = URI.create("https://www.youtube.com/youtubei/v1/player?prettyPrint=false").toURL();
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestMethod("POST");
        conn.setConnectTimeout(7000);
        conn.setReadTimeout(9000);
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        conn.setRequestProperty("Accept", "application/json");
        conn.setRequestProperty("User-Agent", profile.userAgent);
        conn.setRequestProperty("X-YouTube-Client-Name", profile.clientIdHeader);
        conn.setRequestProperty("X-YouTube-Client-Version", profile.clientVersion);

        byte[] payload = body.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream os = conn.getOutputStream()) {
            os.write(payload);
        }

        int code = conn.getResponseCode();
        InputStream stream = code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream();
        if (stream == null) {
            throw new IllegalStateException("Innertube HTTP " + code);
        }

        StringBuilder sb = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
        } finally {
            conn.disconnect();
        }

        if (code < 200 || code >= 300) {
            throw new IllegalStateException("Innertube HTTP " + code);
        }

        JSONObject root = new JSONObject(sb.toString());
        JSONObject playability = root.optJSONObject("playabilityStatus");
        String status = playability != null ? playability.optString("status", "") : "";
        if (!"OK".equals(status)) {
            String reason = playability != null ? playability.optString("reason", status) : "Unplayable";
            throw new IllegalStateException(reason);
        }

        JSONObject videoDetails = root.optJSONObject("videoDetails");
        long durationSeconds = 0L;
        if (videoDetails != null) {
            try {
                durationSeconds = Long.parseLong(videoDetails.optString("lengthSeconds", "0"));
            } catch (Exception ignored) {
                durationSeconds = 0L;
            }
        }
        boolean isLive = videoDetails != null && videoDetails.optBoolean("isLiveContent", false);

        JSONObject streamingData = root.optJSONObject("streamingData");
        if (streamingData == null) {
            throw new IllegalStateException("Missing streamingData");
        }

        JSONArray adaptive = streamingData.optJSONArray("adaptiveFormats");
        String bestUrl = null;
        String bestMime = "audio/mp4";
        int bestScore = -1;

        if (adaptive != null) {
            for (int i = 0; i < adaptive.length(); i++) {
                JSONObject fmt = adaptive.optJSONObject(i);
                if (fmt == null) continue;
                String directUrl = fmt.optString("url", "");
                if (directUrl.isEmpty()) continue;
                String mimeType = fmt.optString("mimeType", "");
                if (!mimeType.startsWith("audio/")) continue;

                int bitrate = fmt.optInt("bitrate", 0);
                // Prefer AAC/M4A or Opus around 96-160kbps for low power & reliable seeking
                int codecBonus = mimeType.contains("mp4a") ? 1000 : (mimeType.contains("opus") ? 900 : 500);
                int bitrateScore = bitrate > 0 ? Math.min(bitrate / 1000, 192) : 64;
                int score = codecBonus + bitrateScore;

                if (score > bestScore) {
                    bestScore = score;
                    bestUrl = directUrl;
                    int semi = mimeType.indexOf(';');
                    bestMime = semi > 0 ? mimeType.substring(0, semi).trim() : mimeType;
                }
            }
        }

        boolean isHls = false;
        if ((bestUrl == null || isLive) && streamingData.has("hlsManifestUrl")) {
            String hls = streamingData.optString("hlsManifestUrl", "");
            if (!hls.isEmpty()) {
                bestUrl = hls;
                bestMime = "application/x-mpegURL";
                isHls = true;
            }
        }

        if (bestUrl == null || bestUrl.isEmpty()) {
            throw new IllegalStateException("No direct audio format available");
        }

        long expiresAtMs = parseExpireMs(bestUrl);
        return new ResolvedAudio(
            videoId,
            bestUrl,
            bestMime,
            profile.userAgent,
            isHls,
            Math.max(0L, durationSeconds),
            expiresAtMs
        );
    }

    private static long parseExpireMs(String audioUrl) {
        long fallback = System.currentTimeMillis() + 4L * 3600L * 1000L;
        try {
            Uri uri = Uri.parse(audioUrl);
            String exp = uri.getQueryParameter("expire");
            if (exp != null && !exp.isEmpty()) {
                long sec = Long.parseLong(exp);
                if (sec > 0L) {
                    return sec * 1000L;
                }
            }
        } catch (Exception ignored) {
            // Use fallback TTL
        }
        return fallback;
    }
}
