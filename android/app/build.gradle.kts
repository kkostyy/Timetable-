plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "ee.mreal.uroki"
    compileSdk = 34

    defaultConfig {
        applicationId = "ee.mreal.uroki"
        minSdk = 26
        targetSdk = 34
        versionCode = 35
        versionName = "1.15.0"
    }

    signingConfigs {
        // Ключ для подписи берётся из переменных окружения (CI) или из debug-ключа.
        create("release") {
            val ks = System.getenv("UROKI_KEYSTORE")
            if (ks != null && file(ks).exists()) {
                storeFile = file(ks)
                storePassword = System.getenv("UROKI_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("UROKI_KEY_ALIAS")
                keyPassword = System.getenv("UROKI_KEY_PASSWORD")
            } else {
                val debug = signingConfigs.getByName("debug")
                storeFile = debug.storeFile
                storePassword = debug.storePassword
                keyAlias = debug.keyAlias
                keyPassword = debug.keyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }

    testOptions { unitTests.isIncludeAndroidResources = true }
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("webassets"))
}

// Веб-версия из папки web/ встраивается в приложение
val copyWeb by tasks.registering(Copy::class) {
    from(rootProject.file("../web")) { exclude("data/**", "sw.js", "icons/icon.svg") }
    into(layout.buildDirectory.dir("webassets/web"))
}
tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.13")
    testImplementation("androidx.test:core:1.6.1")
}
