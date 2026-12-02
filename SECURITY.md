# Security

## Model

- The game runs offline. No accounts, no analytics, no ads; all data stays on the device (`localStorage` inside the app's WebView). Android cloud backup and device-to-device transfer are switched off for the app; players move their data with *Settings → Backup*.
- The only network traffic is the Android update check: `GET https://api.github.com/repos/volodymyr-holovan/shpyhun/releases/latest` and, when the player accepts, the APK download from this repository's release assets. No identifiers are sent beyond what any HTTPS request carries.
- Update URLs are accepted only as `https://github.com/volodymyr-holovan/shpyhun/releases/download/<tag>/<file>.apk` (parsed and normalised, no `..` or encoded characters); redirects may only lead to GitHub's download hosts over HTTPS.
- A downloaded update is installed only if its package name matches, its version is newer, and its signing certificates can be read and are all ours (fail closed); Android's installer enforces the same and asks the player to confirm.
- Imported files (modules, backups) are untrusted: size-capped (3 MB), parsed without `eval`, rendered as text (no `innerHTML`), validated field by field; regular expressions are linear.
- Production builds ship a strict Content Security Policy (`script-src 'self'`, no inline scripts, no remote origins).
- Secret game information is shown only while a player holds the reveal control; Android blocks screenshots, screen recording and the recents preview on game screens (`FLAG_SECURE`) and, on Android 14+, marks the screen as sensitive for accessibility services; iOS covers the app-switcher snapshot and refuses to reveal a role while the screen is recorded or mirrored.
- A location that reads like the spy card (including Latin look-alike letters) is never dealt.
- The release signing key is never in the repository.

## Reporting a problem

Please open a private security advisory on GitHub (*Security → Report a vulnerability*) rather than a public issue. Include the app version (Settings shows it), the device and the steps to reproduce.
