# iOS

The iOS app is prepared but not yet released. Everything that can be done without a Mac is in the repository; CI builds it for the simulator on every push, so the Swift code is compiled even though development happens on Windows.

## What is in place

| Piece | Where |
|---|---|
| Xcode project (Capacitor 8, Swift Package Manager) | `ios/App/` |
| Bundle id `com.volodymyrholovan.shpyhun`, iOS 15+, iPhone and iPad, all orientations | `ios/App/App.xcodeproj` |
| Version sync from `package.json` (`MARKETING_VERSION`, `CURRENT_PROJECT_VERSION`) | `scripts/sync-native-version.mjs` (run by `npm run ios:sync`) |
| App icon 1024² (opaque, as App Store requires) and launch screen | `ios/App/App/Assets.xcassets`, `Base.lproj/LaunchScreen.storyboard`, `scripts/render-icons.mjs` |
| Native `Device` plugin (same JS API as Android) | `ios/App/App/DevicePlugin.swift`, registered in `MainViewController` |
| Platform branches in the web layer | `src/core/platform/native.ts` |
| CI simulator build | `.github/workflows/ci.yml` → job `ios` |
| `ITSAppUsesNonExemptEncryption = false`, development region `uk` | `ios/App/App/Info.plist` |

### Native behaviour on iOS

| Feature | Android | iOS |
|---|---|---|
| Hide roles from screenshots | `FLAG_SECURE` blocks them | Not possible on iOS. The app-switcher snapshot is covered with plain stock, and the role hides when screen recording or mirroring starts (`UIScreen.isCaptured`) |
| Keep the screen on in a round | `FLAG_KEEP_SCREEN_ON` | `isIdleTimerDisabled` |
| Haptics | vibration patterns | Taptic impact (light/medium/heavy by length); long patterns use the system vibration |
| Save / open files | system "Save as" / "Open" | `UIDocumentPickerViewController` (export / open, 3 MB cap) |
| Back gesture | system back button → in-app back | none needed: every screen has a back arrow; edge-swipe navigation is off in the web view |
| Room links | web address and `shpyhun://join` (*Settings → «Посилання на кімнати»*) | `shpyhun://join` only; the web address needs Associated Domains and an `apple-app-site-association` file on the site |
| App updates | from GitHub Releases | App Store / TestFlight only (the in-app updater is disabled on iOS) |
| Tablet scale | on | **off until checked on an iPad** (the native side, `getWindow`, is ready; enable it in `native.ts`) |

## Building on a Mac

Requirements: macOS with Xcode 16+, Node 22, an Apple Developer account for devices and the App Store.

```bash
npm ci
npm run ios:sync          # web build → version sync → copy into ios/
open ios/App/App.xcodeproj
```

In Xcode: select the *App* target → *Signing & Capabilities* → choose your team (the bundle id is already set). Run on a simulator or a device.

## Checklist before the first App Store release

1. Run the full manual test on an iPhone (small and large) and an iPad, both orientations:
   tap-to-reveal, the hand-over guard, timer and sound, keyboard on the names screen, file export/import, dark/light themes, safe areas (notch, home indicator).
2. Decide on iPad scaling: enable it in `src/core/platform/native.ts` (remove the `platform !== 'android'` early return) and check the layout, or keep 1:1.
3. Check that the app-switcher cover appears on game screens and the role hides when screen recording starts (Control Centre → Screen Recording).
4. App Store Connect: app record, privacy "Data Not Collected" (true: nothing leaves the device), age rating, screenshots (6.7" and 13" iPad), description in Ukrainian.
5. Archive in Xcode (*Product → Archive*) and upload; test through TestFlight first.
6. Add `ios` to the release checklist in `docs/RELEASING.md` (version numbers come from `package.json` automatically).

## Known gaps

- Nothing has run on real Apple hardware yet; CI only proves that the project compiles.
- `DevicePlugin.swift` is intentionally small; if a feature misbehaves on a device, the Android implementation (`android/app/src/main/java/.../DevicePlugin.java`) is the reference for the expected behaviour.
