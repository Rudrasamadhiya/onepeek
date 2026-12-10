plugins {
    id("com.android.application")
    id("io.github.rudrasamadhiya.onepeek")
}

android {
    namespace = "dev.onepeek.notes"
    compileSdk = 35
    defaultConfig { applicationId = "dev.onepeek.notes"; minSdk = 24; targetSdk = 35; versionCode = 1; versionName = "1.0" }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}

onepeek { inputs.put("email", "demo@notes.dev") }
