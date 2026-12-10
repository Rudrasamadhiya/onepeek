# onepeek for Android (Kotlin, Java)

Turn any Android app into **one HTML file** anyone can tap through: the real screens, with every button that leads somewhere, plus a 3D map of how they connect. No Node, no install for whoever opens it.

It works for **Kotlin and Java**, **Jetpack Compose and XML views**, and any other app that runs on Android (Flutter, .NET MAUI, NativeScript…), because it reads the running app, not its source.

## Gradle plugin

In your app module's `build.gradle.kts`:

```kotlin
plugins {
    id("com.android.application")
    id("io.github.rudrasamadhiya.onepeek") version "0.1.0"
}
```

Then:

```bash
./gradlew onepeek
```

**No phone, no emulator.** It runs your debug build on this computer (on Robolectric, inside the build), opens it, fills in forms, taps every button it can reach, and writes `app/build/onepeek/<app>.html`. A small app takes under a minute.

To use a real phone or emulator instead (real login, real data from your servers):

```bash
./gradlew onepeekRecord
```

Options:

```kotlin
onepeek {
    appName.set("Corner Shop")          // shown in the file
    device.set("emulator-5554")         // onepeekRecord: which phone, when several are connected
    maxScreens.set(60)                  // stop after this many screens
    minutes.set(15)                     // stop after this long
    inputs.put("email", "me@test.dev")  // typed into fields whose hint or id contains "email"
    inputs.put("password", "demo1234")  // passwords are never typed unless you set one
    variant.set("debug")                // ./gradlew onepeek uses this variant
    accent.set("#ff6b3d")
}
```

Every variant also gets its own tasks: `onepeekDebug`, `onepeekRecordRelease`, `onepeekFreeDebug`…

The plugin turns on `unitTests.isIncludeAndroidResources` (Robolectric needs your resources). It adds nothing to your own tests.

## Any APK, no Gradle (needs a phone or emulator)

```bash
java -jar onepeek.jar --package com.example.shop
java -jar onepeek.jar --apk app-debug.apk --package com.example.shop --out shop.html
```

`java -jar onepeek.jar --help` lists every option. Needs Java 11+ and adb (the Android SDK platform-tools).

## How it works

1. Opens the app (on Robolectric, or on the phone with adb) and reads each screen's element tree: text, buttons, fields. Jetpack Compose and XML views both work.
2. Taps every button it finds. A screen it hasn't seen gets a screenshot; one it has seen becomes a connection. To try the next button it goes back, or relaunches and replays the taps that led there.
3. Fills empty fields with demo values (phone, email, OTP, name…) so sign-in and forms move on.
4. Packs every screenshot and connection into one HTML file with the same viewer and 3D map as onepeek for React Native.

**Safe by default:** it never taps anything labelled pay, buy, place order, send, post, share, delete, remove or log out, never types passwords unless you give one, and turns system animations back on when it's done. Use a test account.

**No phone vs. phone:** on this computer the app runs for real (its code, layouts, theme, navigation), but things that need hardware or Google Play services (camera, maps, push, Play billing) can't run, and network calls go out from your computer. If your app needs a server you can't reach, or a login you can't type, use `onepeekRecord`.

**What the file is:** the screens and taps onepeek saw. Text you type in the file doesn't search or submit anything; for a live, coded preview of a React Native or Expo app use `npx onepeek` instead.

## Building

```bash
./gradlew test                 # crawls a fake shop app, checks the HTML, checks the plugin in an Android build
cd fixtures/compose-shop && ../../gradlew onepeek    # end to end, no phone: a Kotlin + Compose app
cd fixtures/notes-java && ../../gradlew onepeek      # end to end, no phone: a Java + XML app
./gradlew :cli:fatJar          # cli/build/libs/onepeek.jar
./gradlew :gradle-plugin:build
```

`android-runner/` is what runs inside your app's unit-test JVM; it ships inside the plugin as a jar. The viewer (`snap.html`, `snap.js`, `shell.css`, `graph3d.js`) is shared with the npm package in `../src/runtime`.
