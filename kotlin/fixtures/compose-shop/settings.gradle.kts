pluginManagement {
    includeBuild("../..") // onepeek itself, as if from the Plugin Portal
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositories { google(); mavenCentral() }
}
rootProject.name = "compose-shop"
include(":app")
