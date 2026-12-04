#!/bin/bash
# Start the test emulator safely: software GPU without Vulkan (the Vulkan path crashes it on this
# machine), and its temporary files on the drive from android-env.local.sh (EMU_TMP), never on a
# nearly full system drive. The AVD's data partition is a file next to the AVD (config.ini).
# Usage: scripts/android-emulator.sh [avd]   (runs in the foreground; start it in the background)
cd "$(dirname "$0")/.."
source scripts/android-env.sh
AVD="${1:-aa_phone}"
# ANDROID_AVD_HOME (android-env.local.sh) may move the AVDs off the system drive too.
if [ -n "$EMU_TMP" ]; then
  mkdir -p "$EMU_TMP"
  export TMP="$EMU_TMP" TEMP="$EMU_TMP"
fi
exec "$ANDROID_HOME/emulator/emulator" -avd "$AVD" -no-snapshot -no-audio -gpu swiftshader_indirect -feature -Vulkan
