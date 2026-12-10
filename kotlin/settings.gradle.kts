pluginManagement { repositories { gradlePluginPortal(); google(); mavenCentral() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = "onepeek-kotlin"
include("core", "cli", "gradle-plugin", "android-runner")
