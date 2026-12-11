"""Adds the onepeek Gradle plugin (from mavenLocal) to an Android project checked out on a CI machine.

Generic: it finds the settings file and every module that applies the Android application plugin.
Usage: python add-onepeek.py <project dir> [version]
"""
import pathlib
import re
import sys

root = pathlib.Path(sys.argv[1]).resolve()
version = sys.argv[2] if len(sys.argv) > 2 else "0.1.0"
PLUGIN = "io.github.rudrasamadhiya.onepeek"

# 1. Let Gradle find the plugin in mavenLocal.
settings = next((root / n for n in ("settings.gradle.kts", "settings.gradle") if (root / n).exists()), None)
if settings is None:
    sys.exit(f"No settings.gradle(.kts) in {root}")
text = settings.read_text(encoding="utf-8")
if "mavenLocal()" not in text:
    m = re.search(r"pluginManagement\s*\{[^{}]*?repositories\s*\{", text, re.S)
    if m:
        text = text[: m.end()] + "\n        mavenLocal()\n        " + text[m.end():]
    else:
        text = "pluginManagement {\n    repositories {\n        mavenLocal()\n        gradlePluginPortal()\n        google()\n        mavenCentral()\n    }\n}\n" + text
    settings.write_text(text, encoding="utf-8")

# 2. Apply it in every app module.
APP_IDS = [r"com\.android\.application", r"android\.application\b", r"libs\.plugins\.[\w.]*application"]
# Version catalogs can give the Android plugin any alias (`android = { id = "com.android.application" }`).
for toml in root.glob("gradle/*.versions.toml"):
    for alias in re.findall(r"""^\s*([\w.-]+)\s*=\s*\{[^}\n]*id\s*=\s*["']com\.android\.application["']""", toml.read_text(encoding="utf-8"), re.M):
        APP_IDS.append(r"libs\.plugins\." + re.escape(alias.replace("-", ".").replace("_", ".")) + r"\b(?!\.)")
APP = re.compile("|".join(APP_IDS))
added = []
for build in list(root.rglob("build.gradle.kts")) + list(root.rglob("build.gradle")):
    if any(p in ("build", ".gradle", "buildSrc", "build-logic") for p in build.relative_to(root).parts):
        continue
    if build.parent == root:
        continue
    src = build.read_text(encoding="utf-8")
    if not APP.search(src) or PLUGIN in src:
        continue
    kts = build.suffix == ".kts"
    line = f'id("{PLUGIN}") version "{version}"' if kts else f"id '{PLUGIN}' version '{version}'"
    m = re.search(r"^plugins\s*\{", src, re.M)
    if m:
        src = src[: m.end()] + "\n    " + line + src[m.end():]
    else:
        src = "plugins {\n    " + line + "\n}\n" + src
    build.write_text(src, encoding="utf-8")
    added.append(str(build.relative_to(root)))

if not added:
    sys.exit("No Android app module found (none applies com.android.application).")
print("onepeek added to:", ", ".join(added))
