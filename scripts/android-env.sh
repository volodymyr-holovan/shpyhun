# Source before running Gradle or the device scripts:  source scripts/android-env.sh
# Machine-specific values go in scripts/android-env.local.sh (git-ignored), for example:
#   export ANDROID_HOME="E:/Android/sdk"
#   export GRADLE_USER_HOME="E:/Android/gradle-home"
#   export JAVA_HOME="$(cygpath -m "$HOME/.gradle/jdks/eclipse_adoptium-21-amd64-windows.2")"
_here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ -f "$_here/android-env.local.sh" ] && . "$_here/android-env.local.sh"

# Defaults: Android Studio's SDK location and Gradle's own JDK 21 download.
: "${ANDROID_HOME:=${ANDROID_SDK_ROOT:-$HOME/AppData/Local/Android/Sdk}}"
if [ -z "${JAVA_HOME:-}" ]; then
  for j in "$HOME"/.gradle/jdks/*21*; do [ -d "$j" ] && JAVA_HOME="$j" && break; done
fi
# Gradle on Windows wants C:/… paths, not /c/….
command -v cygpath >/dev/null 2>&1 && ANDROID_HOME="$(cygpath -m "$ANDROID_HOME")" && JAVA_HOME="$(cygpath -m "${JAVA_HOME:-}")"
export ANDROID_HOME JAVA_HOME
[ -n "${GRADLE_USER_HOME:-}" ] && export GRADLE_USER_HOME
# PATH needs /e/… forms in Git Bash ("E:" would split at the colon).
if command -v cygpath >/dev/null 2>&1; then
  export PATH="$(cygpath -u "$JAVA_HOME")/bin:$(cygpath -u "$ANDROID_HOME")/platform-tools:$PATH"
else
  export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
fi
unset _here
