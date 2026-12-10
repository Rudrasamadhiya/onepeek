# onepeek on every platform

Goal: any app, whatever it's written in, becomes **one HTML file** anyone can tap through, with its **3D map**. Each platform gets its own installer in its own ecosystem, so nobody needs Node unless their app is JavaScript.

Tick **Done** when `onepeek` builds a working file for a real app on that platform. Tick **Published** when people can install it from that ecosystem's registry.

## Two ways to make the file

| | **From code** (default) | **Record** (`--record`) |
|---|---|---|
| Needs | Only the project folder | The app running: browser, phone or emulator |
| Speed | Seconds to a minute | Minutes |
| Data on screens | Preview / sample data | Real login, real data |
| Taps | What the code says each button opens | What really happened when it was tapped |

Each platform's "From code" and "Record" lines below say how it does each one.

## Checklist

### 1. React Native / Expo (JavaScript, TypeScript)
- [x] Done
- [x] Published (npm: `onepeek` 0.2.0; 0.3.0 waiting for `npm publish`)
- How it works: builds the app's real JS code for the browser.
- Install: `npx onepeek`

### 2. Kotlin, Android (Jetpack Compose and XML views)  ← **in progress**
- [x] Built, from code (no phone): `./gradlew onepeek`. Tested on a fake Kotlin + Compose app (9 screens, 39 s) and a fake Java + XML app (6 screens, 21 s)
- [x] Built, record: `./gradlew onepeekRecord` and `onepeek.jar` (any APK, phone or emulator)
- [ ] Done (works on a real app: your test)
- [ ] Published (Gradle Plugin Portal: `io.github.rudrasamadhiya.onepeek`; `onepeek.jar` on GitHub Releases)
- From code (no phone, no emulator): runs the app inside the build on the PC with Robolectric (a simulated Android on plain Java), opens the start screen, taps every button and screenshots each screen. Same walk as recording, no device. Screens that need real hardware or Google services show as cards.
- Record: runs the real app on a phone or emulator over adb and does the same walk with real data. Faster recording later: a small helper app reads the screen in ~50 ms instead of `uiautomator dump` (~1-2 s).
- Install: one line in `build.gradle.kts`, then `./gradlew onepeek`. Needs Java and the Android SDK, which every Android developer already has. No Node.
- Test app: Agent Bridge (Kotlin + Compose).

### 3. Java, Android
- [x] Built (same Gradle plugin and jar as Kotlin; tested on a fake Java + XML app, multi-Activity)
- [ ] Done (comes with Kotlin: it uses the same Gradle plugin)
- [ ] Published (same Gradle plugin)
- From code and Record: exactly as Kotlin (same bytecode, same plugin).

### 4. Kotlin Multiplatform / Compose Multiplatform
- [ ] Done
- [ ] Published (same Gradle plugin, plus a web option)
- From code / Record: when the app has a `wasmJs` web target, onepeek builds the real code into the file. Otherwise it records it the same way as plain Android.

### 5. Flutter (Dart)
- [x] Built: `flutter/` (Dart package, no dependencies). Tested on a fake Flutter app (10 screens, 21 connections)
- [ ] Done (works on a real app: your test)
- [ ] Published (pub.dev: `onepeek`, name is free; `dart pub publish` needs your Google account)
- From code / Record: Flutter builds for the web (`flutter build web`), so onepeek builds the real app, packs it into one file, and walks it in a browser on the PC: real login, real data, no phone. Plugins with no web version (camera, Bluetooth…) get stubs; the app falls back to Android recording if the web build fails.
- Install: `dart pub global activate onepeek`, then `onepeek`.

### 6. Swift, iOS (SwiftUI and UIKit)
- [ ] Done
- [ ] Published (Swift Package Manager plugin and Homebrew)
- From code: on a Mac, renders each SwiftUI screen the way Xcode Previews do and reads the navigation (`NavigationLink`, `.sheet`, `TabView`) from the source. On Windows/Linux, only a wireframe map from the source, since Apple's UI frameworks only exist on Apple machines.
- Record: runs the app in the iOS Simulator and walks every screen, like Android. Needs a Mac with Xcode.
- Install: `brew install onepeek`, or `swift package onepeek` inside the project.

### 7. Objective-C, iOS
- [ ] Done (comes with Swift: same simulator recording)
- [ ] Published (same Homebrew / SwiftPM package)

### 8. .NET MAUI / Xamarin (C#)
- [ ] Done
- [ ] Published (NuGet, as a `dotnet` tool)
- From code: reads the XAML pages and Shell routes for the map. Record: the Android build, the same way as Kotlin.
- Install: `dotnet tool install -g onepeek`

### 9. Ionic / Capacitor / Cordova (web inside an app)
- [ ] Done
- [ ] Published (npm, inside `onepeek`)
- From code / Record: the app is already a web app, so onepeek builds it and stubs the native plugins, like Expo. Runs in the browser.

### 10. NativeScript (JavaScript)
- [ ] Done
- [ ] Published (npm, inside `onepeek`)
- Record: the Android build, like Kotlin, since NativeScript draws native views. From code: the map from its page files.

## Build order

1. Kotlin + Java: from-code mode (Robolectric), then faster recording.
2. Flutter: web build in the browser.
3. Then Swift, Compose Multiplatform, .NET MAUI, Ionic/Capacitor, NativeScript.

## What every platform shares

- The **viewer**: the phone frame, the 3D map and the screen list. It's one HTML/JS template, and every installer carries its own copy, so no Node is needed at run time.
- The **file format**: every platform writes the same screen + link data into the file, so the map works the same everywhere.
- The **rules**: works offline, never crashes the build (a broken screen becomes a card), no AI, no account, nothing leaves the machine.
