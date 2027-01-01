# Google Play

The app is prepared for Google Play but not published there. This page says what is ready, what to answer in the
Play Console, and what only the owner can do. Rules were checked on 1 January 2027; read the linked pages again
before the first upload, they change.

## What is ready in the repository

| | |
|---|---|
| Bundle | `scripts/android-build.sh play` builds `android/app/build/outputs/bundle/playRelease/app-play-release.aab`, signed with the key in `android/keystore/`. |
| No self-update | The flavour `play` has neither `UpdaterPlugin` nor `REQUEST_INSTALL_PACKAGES`: an app from Play may be updated by Play only ([policy](https://support.google.com/googleplay/android-developer/answer/16559646)). The flavour `github` keeps both. `scripts/play-check.mjs` looks into the built bundle. |
| Target API | 36 (Android 16), the level Play has asked of new apps since 31 August 2026 ([rule](https://support.google.com/googleplay/android-developer/answer/11926878)). |
| Permissions | `INTERNET`, `VIBRATE`. Nothing to declare. |
| Native libraries | None, so the 16 KB page rule does not apply. |
| Privacy policy | `public/privacy.html` in Ukrainian, German and English, at <https://volodymyr-holovan.github.io/shpyhun/privacy.html> once the release with it is out. In the app: *Settings → Приватність* and under the code field. |
| Rules for what players write | On the same page; entering a room accepts them: «Заходячи, ти погоджуєшся з правилами кімнат» stands under the code field until the first room has been entered, and in «Кімната» on the menu always. The admin removes a player for good, and «Відгук» in the room reports a breach. |
| Store texts | `store/play/uk-UA` and `store/play/de-DE`: title (30), short (80) and full description (4000). |
| Pictures | `store/play/graphics`: icon 512×512, feature graphic 1024×500, screenshots of phone and tablet. `node scripts/store-pictures.mjs` makes them anew from the running app. |

Both flavours have one `applicationId`, so a phone holds one of them. For a player to move from the GitHub app to
the one from Play without losing anything, both must be signed with the same key: see step 3 below.

## Steps for the owner

1. **Account.** <https://play.google.com/console>, one payment of 25 USD and a check of identity. The name of the
   account becomes public. In the EU the account says whether it is a trader: a free game without ads or sales is
   not.
2. **Create the app.** Default language Ukrainian, game, free. Add German as a translation. Leave other languages
   out while the app speaks only these two.
3. **Signing, before any upload to open testing or production.** *Play app signing → Change key → Provide a copy of
   your app signing key* and follow the instructions for `android/keystore/shpyhun-release.jks`
   ([help](https://support.google.com/googleplay/android-developer/answer/9842756)). If Google makes its own key
   instead, everybody who has the app from GitHub has to remove it first and loses names and sets. This cannot be
   changed later.
4. **Closed test.** A personal account opened after November 2023 needs 12 testers who stay for 14 days in a row
   before it may ask for production ([rule](https://support.google.com/googleplay/android-developer/answer/14151465)).
   They must really play; one evening with friends is a good start.
   The key then also signs what is uploaded. If Google offers to register an upload key of its own, a new one is
   safer, but `scripts/android-build.sh play` has to sign with it then (`keystore.properties`).
5. **Fill in the forms** with the answers below, upload the bundle, the texts and the pictures. Under *App content*
   Play also asks for the address of the privacy policy (it must be online by then, so release 1.12.0 first) and
   whether the app uses an advertising ID: *No*.
   Room links open the app only if `assetlinks.json` (`docs/RELEASING.md`) names the certificate Play signs with. With
   step 3 done it is the one given there.
6. **Registration of the package name.** Android checks developers worldwide from 2027
   ([dates](https://developer.android.com/developer-verification)): an app that nobody has registered is blocked at
   installation unless the user goes through a long detour. This concerns the **APK from GitHub as well**. Registering
   `com.volodymyrholovan.shpyhun` and its key in the Play Console settles both.

## Answers for the forms

**Data safety.** Does the app collect or share user data? *No.* What players write in rooms is encrypted between
their phones, and such data need not be declared ([rule](https://support.google.com/googleplay/android-developer/answer/10787469)).
The relays see an IP address, which the app neither reads nor uses. The Google form for feedback opens in the
browser and is filled in by the player. Encrypted in transit: *yes*. Accounts: *none*.

**Ads:** no. **App access:** everything is open without an account. For the reviewer: “Playing in a room needs two
devices: open any game → Нова гра → У кожного свій → create a room, type its code on the other device.”

**Target audience:** 13–15, 16–17, 18 and over. Not for children: the Families rules would apply, and the words
name alcohol, cigarettes and a few drugs.

**Content rating (IARC).** Category: game. Answer as it is:
- violence: none is shown; «Мафія» and «Бункер» speak of killing and catastrophe in words;
- fear: no; sexual content: single words without description («стриптизерша», «коханка»); no nudity;
- language: mild («лайно»); no gambling, a card game or a casino is only named;
- alcohol, tobacco, drugs: named in words and facts, nothing encourages them;
- users interact: **yes**, in rooms entered by a code; no location is shared; nothing is sold.

Expect about PEGI 12 or 16 and USK 12 or 16.

**Government, finance, health, news:** none of them.

## What may still go wrong

- **Names of games.** «Codenames», «Just One» and «Alias» are trademarks of their publishers. The store texts and
  pictures describe these games without naming them, but inside the app the names stay. A publisher can complain and
  Google then takes the app down until the name is changed. Names of our own, like «17%» and «Брехалище», would end
  that risk.
- **The narrator's voice** is made with a model whose weights are licensed for non-commercial use
  (`docs/research/mafia-voice.md`). A free game without ads is fine; paid features or ads are not.
- **User content.** The policy has no exception for closed rooms
  ([rule](https://support.google.com/googleplay/android-developer/answer/9876937)). If a reviewer asks for more,
  a «Поскаржитися» button beside a player's name is the next step.
- **The first version code.** Play refuses a version code it has seen. Both flavours count the same
  (`x*10000 + y*100 + z`), so every upload needs a new version.

## Each later release

`scripts/android-release.sh` publishes the APK on GitHub. For Play run `scripts/android-build.sh play`,
`node scripts/play-check.mjs`, and upload the bundle by hand; its notes come from `src/core/news/notes`.
