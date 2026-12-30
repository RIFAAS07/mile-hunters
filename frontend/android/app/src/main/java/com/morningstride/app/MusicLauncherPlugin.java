package com.morningstride.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.media.AudioManager;
import android.os.SystemClock;
import android.util.Base64;
import android.view.KeyEvent;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@CapacitorPlugin(name = "MusicLauncher")
public class MusicLauncherPlugin extends Plugin {

    private static final String[] KNOWN_MUSIC_PACKAGES = new String[] {
        "com.google.android.youtube",
        "com.google.android.apps.youtube.music",
        "com.spotify.music",
        "com.jio.media.jiobeats",
        "com.gaana",
        "com.bsbportal.music",
        "com.amazon.mp3",
        "com.apple.android.music",
        "com.soundcloud.android",
        "com.miui.player",
        "com.sec.android.app.music",
        "com.oneplus.music",
        "com.coloros.music",
        "com.heytap.music",
        "com.oppo.music",
        "com.vivo.music",
        "com.android.bbkmusic",
        "com.sonyericsson.music",
        "org.videolan.vlc",
        "com.maxmpz.audioplayer",
        "in.krosbits.musicolet",
        "com.shaiban.audioplayer.mplayer",
        "com.rhmsoft.pulsar",
        "com.piyush.music"
    };

    private String drawableToBase64(Drawable drawable) {
        if (drawable == null) return "";
        try {
            int size = 96;
            Bitmap bitmap;
            if (drawable instanceof BitmapDrawable && ((BitmapDrawable) drawable).getBitmap() != null) {
                bitmap = Bitmap.createScaledBitmap(((BitmapDrawable) drawable).getBitmap(), size, size, true);
            } else {
                bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
                Canvas canvas = new Canvas(bitmap);
                drawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
                drawable.draw(canvas);
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, out);
            return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    @PluginMethod
    public void getInstalledMusicApps(PluginCall call) {
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        Set<String> packages = new LinkedHashSet<>();

        // 1. Discover every installed app registered for Android's Music category
        try {
            Intent musicIntent = new Intent(Intent.ACTION_MAIN);
            musicIntent.addCategory(Intent.CATEGORY_APP_MUSIC);
            List<ResolveInfo> resolved = pm.queryIntentActivities(musicIntent, 0);
            for (ResolveInfo info : resolved) {
                if (info.activityInfo != null && info.activityInfo.packageName != null) {
                    packages.add(info.activityInfo.packageName);
                }
            }
        } catch (Exception ignored) {
        }

        // 2. Also probe popular music streaming & OEM music player packages
        for (String pkg : KNOWN_MUSIC_PACKAGES) {
            try {
                Intent launch = pm.getLaunchIntentForPackage(pkg);
                if (launch != null) {
                    packages.add(pkg);
                }
            } catch (Exception ignored) {
            }
        }

        // Never include ourselves
        packages.remove(context.getPackageName());

        JSArray result = new JSArray();
        for (String pkg : packages) {
            try {
                ApplicationInfo appInfo = pm.getApplicationInfo(pkg, 0);
                CharSequence label = pm.getApplicationLabel(appInfo);
                Drawable icon = pm.getApplicationIcon(appInfo);

                JSObject item = new JSObject();
                item.put("packageName", pkg);
                item.put("name", label != null ? label.toString() : pkg);
                item.put("icon", drawableToBase64(icon));
                result.put(item);
            } catch (Exception ignored) {
            }
        }

        JSObject ret = new JSObject();
        ret.put("apps", result);
        call.resolve(ret);
    }

    @PluginMethod
    public void getAllLaunchableApps(PluginCall call) {
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        JSArray result = new JSArray();
        Set<String> seen = new LinkedHashSet<>();

        try {
            Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
            mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> resolved = pm.queryIntentActivities(mainIntent, 0);
            for (ResolveInfo info : resolved) {
                if (info.activityInfo == null || info.activityInfo.packageName == null) continue;
                String pkg = info.activityInfo.packageName;
                if (pkg.equals(context.getPackageName()) || seen.contains(pkg)) continue;
                seen.add(pkg);
                try {
                    CharSequence label = info.loadLabel(pm);
                    JSObject item = new JSObject();
                    item.put("packageName", pkg);
                    item.put("name", label != null ? label.toString() : pkg);
                    item.put("icon", "");
                    result.put(item);
                } catch (Exception ignored) {
                }
            }
        } catch (Exception ignored) {
        }

        JSObject ret = new JSObject();
        ret.put("apps", result);
        call.resolve(ret);
    }

    @PluginMethod
    public void launchMusicApp(PluginCall call) {
        String packageName = call.getString("packageName");
        if (packageName == null || packageName.trim().isEmpty()) {
            call.reject("Missing packageName");
            return;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            Intent intent = pm.getLaunchIntentForPackage(packageName);
            if (intent == null) {
                call.reject("Music app is not installed or cannot be launched.");
                return;
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("launched", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to open music app: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openDefaultMusicPicker(PluginCall call) {
        try {
            Intent intent = new Intent(Intent.ACTION_MAIN);
            intent.addCategory(Intent.CATEGORY_APP_MUSIC);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Intent chooser = Intent.createChooser(intent, "Open Music App");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No music app found on this phone.");
        }
    }

    @PluginMethod
    public void mediaControl(PluginCall call) {
        String action = call.getString("action", "play_pause");
        int keyCode = KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
        if ("next".equals(action)) {
            keyCode = KeyEvent.KEYCODE_MEDIA_NEXT;
        } else if ("previous".equals(action)) {
            keyCode = KeyEvent.KEYCODE_MEDIA_PREVIOUS;
        } else if ("pause".equals(action)) {
            keyCode = KeyEvent.KEYCODE_MEDIA_PAUSE;
        } else if ("play".equals(action)) {
            keyCode = KeyEvent.KEYCODE_MEDIA_PLAY;
        }

        try {
            AudioManager audioManager = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (audioManager == null) {
                call.reject("AudioManager unavailable");
                return;
            }
            long eventTime = SystemClock.uptimeMillis();
            KeyEvent down = new KeyEvent(eventTime, eventTime, KeyEvent.ACTION_DOWN, keyCode, 0);
            KeyEvent up = new KeyEvent(eventTime, eventTime, KeyEvent.ACTION_UP, keyCode, 0);
            audioManager.dispatchMediaKeyEvent(down);
            audioManager.dispatchMediaKeyEvent(up);

            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("action", action);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not control music playback: " + e.getMessage());
        }
    }
}
