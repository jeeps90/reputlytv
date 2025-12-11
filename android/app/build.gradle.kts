plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "ai.reputly.tv"
    compileSdk = 34

    defaultConfig {
        applicationId = "ai.reputly.tv"
        minSdk = 23
        targetSdk = 34
        versionCode = 11
        versionName = "1.7.3"

        // CMS base URL for player content
        buildConfigField("String", "CMS_BASE_URL", "\"https://tv.reputly.ai\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }

    // Support ARM64 for Fire TV
    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "armeabi-v7a")
            isUniversalApk = true
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("androidx.webkit:webkit:1.9.0")
    
    // OkHttp for reliable HTTP calls on Fire TV
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
}
