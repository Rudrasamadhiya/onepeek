import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import org.jetbrains.kotlin.gradle.dsl.KotlinVersion
plugins { kotlin("jvm"); `java-library` }

java { sourceCompatibility = JavaVersion.VERSION_11; targetCompatibility = JavaVersion.VERSION_11 }
// The core also runs inside apps' unit-test JVMs, next to whatever Kotlin they use.
kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_11); apiVersion.set(KotlinVersion.KOTLIN_1_9); languageVersion.set(KotlinVersion.KOTLIN_1_9) } }

// The viewer is shared with the npm package: one copy, in ../../src/runtime.
val viewer by tasks.registering(Copy::class) {
    from("../../src/runtime") { include("shell.css", "graph3d.js", "snap.js", "snap.html") }
    into(layout.buildDirectory.dir("viewer/onepeek-viewer"))
}
sourceSets.main { resources.srcDir(viewer.map { layout.buildDirectory.dir("viewer").get() }) }
tasks.processResources { dependsOn(viewer) }

dependencies { testImplementation(kotlin("test")) }
tasks.test { useJUnitPlatform() }
