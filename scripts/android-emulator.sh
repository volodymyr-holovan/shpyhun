#!/bin/bash
# Start the test emulator safely: the host GPU without Vulkan (the Vulkan path crashes it on this
# machine, and the software GPU's shader JIT crashes it in long Mafia deals), and its temporary
# files on the drive from android-env.local.sh (EMU_TMP), never on a nearly full system drive.
# The AVD's data partition is a file next to the AVD (config.ini).
# Usage: scripts/android-emulator.sh [avd]   (runs in the foreground; start it in the background)
#        EMU_GPU=swiftshader_indirect scripts/android-emulator.sh   (machines without a usable GPU)
cd "$(dirname "$0")/.."
source scripts/android-env.sh
AVD="${1:-aa_phone}"
# ANDROID_AVD_HOME (android-env.local.sh) may move the AVDs off the system drive too.
if [ -n "$EMU_TMP" ]; then
  mkdir -p "$EMU_TMP"
  export TMP="$EMU_TMP" TEMP="$EMU_TMP"
fi
# A crashed emulator leaves its locks behind (files or folders), and the next start then crashes
# at once. Remove them only when no emulator is running.
AVD_DIR="${ANDROID_AVD_HOME:-$HOME/.android/avd}/$AVD.avd"
if ! tasklist 2>/dev/null | grep -qi qemu-system && ! pgrep -f qemu-system >/dev/null 2>&1; then
  rm -rf "$AVD_DIR/hardware-qemu.ini.lock" "$AVD_DIR/multiinstance.lock"
fi
exec "$ANDROID_HOME/emulator/emulator" -avd "$AVD" -no-snapshot -no-audio -gpu "${EMU_GPU:-host}" -feature -Vulkan
