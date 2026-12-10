import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.dsl.KotlinVersion

// Runs inside the app's own unit-test JVM (Robolectric), so it's built against the oldest
// APIs apps are likely to have and ships as plain classes, carried inside the Gradle plugin.
plugins { id("com.android.library"); kotlin("android") }

android {
    namespace = "io.github.rudrasamadhiya.onepeek.runner"
    compileSdk = 35
    defaultConfig { minSdk = 21 }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_11; targetCompatibility = JavaVersion.VERSION_11 }
}
kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_11)
        apiVersion.set(KotlinVersion.KOTLIN_1_9)
        languageVersion.set(KotlinVersion.KOTLIN_1_9)
    }
}

dependencies {
    compileOnly(project(":core"))
    compileOnly(platform("androidx.compose:compose-bom:2024.01.00"))
    compileOnly("androidx.compose.ui:ui")
    compileOnly("org.robolectric:robolectric:4.14.1")
    compileOnly("junit:junit:4.13.2")
}

val runnerJar by tasks.registering(Jar::class) {
    archiveFileName.set("onepeek-android-runner.jar")
    from(tasks.named("compileReleaseKotlin").map { (it as org.jetbrains.kotlin.gradle.tasks.KotlinCompile).destinationDirectory })
}
