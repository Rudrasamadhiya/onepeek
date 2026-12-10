plugins {
    kotlin("jvm") version "2.1.21" apply false
    kotlin("android") version "2.1.21" apply false
    id("com.android.library") version "8.7.3" apply false
    id("com.gradle.plugin-publish") version "1.3.1" apply false
}
allprojects {
    group = "io.github.rudrasamadhiya.onepeek"
    version = "0.1.0"
}
