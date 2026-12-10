import org.jetbrains.kotlin.gradle.dsl.JvmTarget
plugins { kotlin("jvm"); `java-gradle-plugin`; id("com.gradle.plugin-publish") }

java { sourceCompatibility = JavaVersion.VERSION_11; targetCompatibility = JavaVersion.VERSION_11 }
kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_11) } }

// The plugin carries the core inside it, so the Plugin Portal is the only thing to publish.
sourceSets.main {
    kotlin.srcDir("../core/src/main/kotlin")
}
tasks.processResources {
    from(project(":core").tasks.named("viewer")) { into("onepeek-viewer") }
    // What runs inside the app's unit-test JVM for the no-phone mode.
    from(project(":core").tasks.named("jar")) { into("onepeek-runtime"); rename { "onepeek-core.jar" } }
    from(project(":android-runner").tasks.named("runnerJar")) { into("onepeek-runtime") }
}

dependencies { compileOnly("com.android.tools.build:gradle-api:8.7.3") }
evaluationDependsOn(":core")
evaluationDependsOn(":android-runner")

gradlePlugin {
    website.set("https://rudrasamadhiya.github.io/onepeek/")
    vcsUrl.set("https://github.com/Rudrasamadhiya/onepeek")
    plugins {
        create("onepeek") {
            id = "io.github.rudrasamadhiya.onepeek"
            implementationClass = "io.github.rudrasamadhiya.onepeek.gradle.OnepeekPlugin"
            displayName = "onepeek"
            description = "Turn your Android app into one HTML file anyone can tap through, with a 3D map of every screen. Run ./gradlew onepeek."
            tags.set(listOf("android", "kotlin", "jetpack-compose", "preview", "demo", "share", "html", "prototype"))
        }
    }
}

dependencies { testImplementation(kotlin("test")) }
tasks.test { useJUnitPlatform() }

// TestKit loads the plugin in its own class loader; give it AGP there, as a real build would.
val agpForTests: Configuration by configurations.creating
dependencies { agpForTests("com.android.tools.build:gradle:8.7.3") }
tasks.pluginUnderTestMetadata { pluginClasspath.from(agpForTests) }
