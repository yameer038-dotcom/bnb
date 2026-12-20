"""Build the Android app (APK) that opens SYRIAbnb from a laptop on the same Wi-Fi.

    python mobile/build_apk.py

The result is mobile/out/SYRIAbnb-LAN.apk. The build happens in ~/bnb-apk-build, outside OneDrive (it is about a
gigabyte of generated files), and needs, one time:
- a JDK 21 (JAVA_HOME, or C:/Program Files/Android/openjdk/jdk-21.*),
- the Android command-line tools in ~/android-sdk (ANDROID_HOME), with the licences accepted and the packages
  platform-tools, platforms;android-37.0 and build-tools;37.0.0 installed (see mobile/README.md).
The app itself is only mobile/www/index.html (it asks for the laptop's address and opens it) wrapped by Capacitor.
"""
import glob
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = Path(os.environ.get("APK_WORK") or Path.home() / "bnb-apk-build")
SDK = Path(os.environ.get("ANDROID_HOME") or Path.home() / "android-sdk")
OUT = HERE / "out"


def jdk() -> str:
    if os.environ.get("JAVA_HOME"):
        return os.environ["JAVA_HOME"]
    found = sorted(glob.glob("C:/Program Files/Android/openjdk/jdk-21*")) + sorted(glob.glob("C:/Program Files/Eclipse Adoptium/jdk-21*"))
    if not found:
        sys.exit("No JDK 21 found: set JAVA_HOME.")
    return found[-1]


def run(command: list[str], cwd: Path, env: dict) -> None:
    print(">", " ".join(command), flush=True)
    subprocess.run(command, cwd=cwd, env=env, check=True, shell=(os.name == "nt"))


def main() -> None:
    if not (SDK / "platforms").exists():
        sys.exit(f"The Android SDK is not set up in {SDK}: see mobile/README.md")
    env = {**os.environ, "JAVA_HOME": jdk(), "ANDROID_HOME": str(SDK), "ANDROID_SDK_ROOT": str(SDK)}

    WORK.mkdir(parents=True, exist_ok=True)
    for name in ("package.json", "capacitor.config.json"):
        shutil.copy2(HERE / name, WORK / name)
    shutil.rmtree(WORK / "www", ignore_errors=True)
    shutil.copytree(HERE / "www", WORK / "www")

    run(["npm", "install"], WORK, env)
    if not (WORK / "android").exists():
        run(["npx", "cap", "add", "android"], WORK, env)
    run(["npx", "cap", "sync", "android"], WORK, env)
    (WORK / "android" / "local.properties").write_text(f"sdk.dir={str(SDK).replace(chr(92), '/')}\n", encoding="utf-8")
    gradle = "gradlew.bat" if os.name == "nt" else "./gradlew"
    run([gradle, "assembleDebug", "--no-daemon", "--console=plain"], WORK / "android", env)

    apk = WORK / "android" / "app" / "build" / "outputs" / "apk" / "debug" / "app-debug.apk"
    OUT.mkdir(exist_ok=True)
    shutil.copy2(apk, OUT / "SYRIAbnb-LAN.apk")
    print(f"\nDone: {OUT / 'SYRIAbnb-LAN.apk'} ({(OUT / 'SYRIAbnb-LAN.apk').stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
