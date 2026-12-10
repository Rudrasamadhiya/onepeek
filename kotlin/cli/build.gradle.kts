import org.jetbrains.kotlin.gradle.dsl.JvmTarget
plugins { kotlin("jvm"); application }

java { sourceCompatibility = JavaVersion.VERSION_11; targetCompatibility = JavaVersion.VERSION_11 }
kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_11) } }
dependencies { implementation(project(":core")) }
application { mainClass.set("io.github.rudrasamadhiya.onepeek.cli.MainKt"); applicationName = "onepeek" }

// One runnable jar: java -jar onepeek.jar
tasks.register<Jar>("fatJar") {
    archiveFileName.set("onepeek.jar")
    manifest { attributes["Main-Class"] = "io.github.rudrasamadhiya.onepeek.cli.MainKt" }
    duplicatesStrategy = DuplicatesStrategy.EXCLUDE
    from(sourceSets.main.get().output)
    dependsOn(configurations.runtimeClasspath)
    from({ configurations.runtimeClasspath.get().filter { it.name.endsWith("jar") }.map { zipTree(it) } })
}
