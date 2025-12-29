# ProGuard rules for Reputly TV

# Keep WebView JavaScript interface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep WebView
-keepclassmembers class * extends android.webkit.WebViewClient {
    public void *(android.webkit.WebView, java.lang.String, android.graphics.Bitmap);
    public boolean *(android.webkit.WebView, java.lang.String);
}
-keepclassmembers class * extends android.webkit.WebViewClient {
    public void *(android.webkit.WebView, java.lang.String);
}

# Keep BuildConfig
-keep class ai.reputly.tv.BuildConfig { *; }

# Keep Kotlin metadata
-keepattributes *Annotation*
-keep class kotlin.Metadata { *; }

# Keep Room database entities
-keep class ai.reputly.tv.data.** { *; }
-keep class ai.reputly.tv.sync.** { *; }

# Keep ExoPlayer classes
-keep class com.google.android.exoplayer2.** { *; }

# Keep Retrofit/OkHttp if used
-keep class retrofit2.** { *; }
-keep class okhttp3.** { *; }

# Keep Gson serialization if used
-keep class com.google.gson.** { *; }
-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# Keep WorkManager
-keep class androidx.work.** { *; }

# Prevent obfuscation of classes used with reflection
-keepclassmembers class * implements android.os.Parcelable {
    static ** CREATOR;
}
