# Research: the Mafia narrator voice

The narrator lines in `src/games/mafia/assets/voice/uk/<key>.m4a` were made on 2026-12-04, offline, with VoiceStudio 0.5.8 on a Windows PC with an RTX 3060 (6 GB). There is one file per key of `src/games/mafia/i18n/uk/voice.ts`, 73 in total. The full working notes are outside the repository in `E:\Android\voice\REPORT.md`, together with the reference clips, the WAV masters and the scripts.

## Sources and licences

| Part | What | Licence |
|---|---|---|
| Voice reference | Male reader "Mykyta", clip `54879.ogg` (7.0 s after trimming), from the OpenTTS-UK dataset: https://huggingface.co/datasets/Yehor/opentts-uk (`data/mykyta.zip`) | **Apache-2.0**, stated per voice in https://github.com/egorsmkv/ukrainian-tts-datasets (`mykyta/README.md`) |
| Clip selection | Audiobox-Aesthetics scores: https://huggingface.co/datasets/Yehor/opentts-uk-aesthetics | CC-BY-4.0 (used only to choose clips) |
| TTS model | OmniVoice, `k2-fsa/OmniVoice` (VoiceStudio's default engine), zero-shot voice cloning: https://huggingface.co/k2-fsa/OmniVoice | Code Apache-2.0; **weights CC-BY-NC** (non-commercial, because of the training data). VoiceStudio's registry also lists Boson AI (Higgs Audio 2) and Meta Llama 3 terms for the audio tokenizer |
| App used to run it | VoiceStudio (Electron app around OmniVoice) | AGPL-3.0 (the app only; it does not cover generated audio) |
| Transcript check | Whisper large-v3 (`Systran/faster-whisper-large-v3`, via VoiceStudio's WhisperX engine) | MIT |

**Consequence:** the recordings are fine for this free, ad-free, non-commercial app, credited as "Voice: OmniVoice (k2-fsa), cloned from the OpenTTS-UK voice Mykyta (Yehor Smoliakov, Apache-2.0)". If the app ever becomes commercial, the lines must be re-made with an engine whose weights allow commercial use.

**Why this engine and voice:** OmniVoice is the only engine in this VoiceStudio build that both speaks Ukrainian and runs in 6 GB of VRAM. Supertonic-3 also has Ukrainian but only preset voices; MOSS-TTS-v1.5 (8B) is too large. I compared four Mykyta and three Oleksa references, plus the female voice Tetiana, on seven test lines. Mykyta 54879 gave the deepest voice (output F0 about 105–110 Hz) and a calm, even delivery, and it was the only male reference whose output Whisper transcribed with zero errors.

## Settings

- `POST http://127.0.0.1:3900/generate` (VoiceStudio local API)
- Parameters: `language=uk`, `ref_audio` = the reference WAV, `ref_text` = its exact transcript («Ця звістка дуже збентежила Богуна, бо поділення України погрожувало її волі.»), `num_step=32`, `guidance_scale=2.0`, `speed=0.92`, `effect_preset=raw`, `seed=11` (retries 12–14)
- Output: 24 kHz mono WAV

## Export to the app

The export runs `scripts/export.sh` from the working folder:

1. High-pass at 60 Hz, then trim silence at both ends (−50 dBFS) and keep 120 ms of silence at each end.
2. Mono 48 kHz, two-pass `loudnorm` to −16 LUFS, TP −2 dBTP, linear mode. Clips are padded with 3 s of silence while measured, because `loudnorm` is unreliable under 3 s.
3. Correct the residual with a static gain plus a look-ahead limiter at −2.5 dBFS.
4. Encode AAC-LC `.m4a`, mono, 24 kHz (what the model gives), 36 kb/s, `+faststart`. Until 1.5.0 the files were 48 kHz at 48 kb/s: a quarter larger, with nothing in the upper half.

Result: −16.6 to −15.7 LUFS, AAC true peak ≤ −0.6 dBTP, no clipping. The 73 files hold 227 s of speech and total **1.14 MB**.

## Regenerating a line

Text must reach the API as UTF-8. Passing Cyrillic as a command-line argument to `curl.exe` from Git Bash arrives as cp1251 mojibake, and the model then speaks gibberish.

```bash
VS="D:/Programs/VoiceStudio/resources/cli/voicestudio.exe"
$VS engines list > /dev/null        # starts the VoiceStudio backend in the background
printf '%s' 'Мафія засинає.' > line.txt
printf '%s' 'Ця звістка дуже збентежила Богуна, бо поділення України погрожувало її волі.' > ref.txt
curl -s -o mafia_sleep.wav -X POST http://127.0.0.1:3900/generate \
  -F "text=<line.txt" -F "ref_text=<ref.txt" \
  -F "ref_audio=@E:/Android/voice/refs/opentts-mykyta/54879.wav" \
  --form-string language=uk --form-string num_step=32 --form-string guidance_scale=2.0 \
  --form-string speed=0.92 --form-string seed=11 --form-string effect_preset=raw
$VS transcribe --language uk mafia_sleep.wav     # must read back as the line's text
bash E:/Android/voice/scripts/export.sh out/ mafia_sleep.wav   # out/mafia_sleep.m4a
$VS stop
```

`E:\Android\voice\scripts\render_lines.py <voice.ts> <outdir> --keys k1,k2 --force` does the same for chosen keys. It renders each key, transcribes it, retries seeds 11→14 and then the input tweaks in its `TWEAKS` table, and records every attempt in `results.json`.

## Transcript check

Each WAV master was transcribed with Whisper large-v3 (`language=uk`). The transcript was compared with the line text after normalisation: lower case, no punctuation, apostrophes unified, digits mapped back (Whisper writes «30» for «тридцять»). **73 of 73 match.** Whisper cannot hear word stress, so a match proves the words are recognisable, not that every stress is right. The lines below still need a listen by a native speaker:

- vocatives: `commissar_choose`, `don_choose`, `doctor_choose`, `courtesan_choose`, `maniac_choose`, `bodyguard_choose`, `journalist_choose`, `cupid_choose`, `cupid_touch`, `kamikaze_trigger`
- other words: `win_draw` (нічия́), `vote_revote`, `timer_oneMinute`

Input tweaks: `win_draw` was synthesised from «У місті не залишилося нікого. Нічия́.» (a full stop instead of the comma before «Нічия», plus the stress mark U+0301). `lovers_wake_phone` is cut from `lovers_wake`; see the table. The text shown on screen is unchanged.

| Key | Match | Notes |
|---|---|---|
| `night_first_start` | yes |  |
| `night_start` | yes | seed 13 (earlier seeds misheard: «Настояніч місто засинає.»; «Настоє ніч, місто засинає.») |
| `night_closeEyes` | yes |  |
| `night_pass_start` | yes |  |
| `night_pass_done` | yes |  |
| `day_start` | yes |  |
| `mafia_meet` | yes |  |
| `mafia_wake` | yes |  |
| `mafia_choose` | yes |  |
| `mafia_sleep` | yes |  |
| `don_wake` | yes |  |
| `don_choose` | yes |  |
| `don_sleep` | yes |  |
| `commissar_wake` | yes |  |
| `commissar_choose` | yes |  |
| `commissar_sleep` | yes |  |
| `sergeant_meet` | yes |  |
| `commissarSergeant_wake` | yes |  |
| `commissarSergeant_sleep` | yes |  |
| `doctor_wake` | yes |  |
| `doctor_choose` | yes |  |
| `doctor_sleep` | yes |  |
| `courtesan_wake` | yes |  |
| `courtesan_choose` | yes |  |
| `courtesan_sleep` | yes |  |
| `maniac_wake` | yes |  |
| `maniac_choose` | yes |  |
| `maniac_sleep` | yes |  |
| `bodyguard_wake` | yes |  |
| `bodyguard_choose` | yes | seed 12 (earlier seeds misheard: «Охронцю, кого охороняєш?») |
| `bodyguard_sleep` | yes |  |
| `journalist_wake` | yes |  |
| `journalist_choose` | yes | seed 13 (earlier seeds misheard: «Журналісти, яких двох гравців порівнюєш?»; «Журналісти, яких двох гравців порівнюєш?») |
| `journalist_sleep` | yes |  |
| `cupid_wake` | yes |  |
| `cupid_choose` | yes | seed 13 (earlier seeds misheard: «Купідони – обери двох закоханих.»; «Купідони – обери двох закоханих.») |
| `cupid_sleep` | yes |  |
| `cupid_touch` | yes |  |
| `lovers_wake_phone` | yes | 8 direct takes (seeds 11-14, plain and with a comma before «й») were all heard by Whisper as «очі і»; the master is cut from lovers_wake.wav, whose identical sentence Whisper reads as «очі й». The best direct take is kept as lovers_wake_phone.alt-tts.wav.bak |
| `lovers_wake` | yes |  |
| `lovers_sleep` | yes |  |
| `morning_dead_one` | yes |  |
| `morning_dead_many` | yes |  |
| `morning_dead_none` | yes |  |
| `morning_lovers` | yes |  |
| `kamikaze_trigger` | yes |  |
| `reveal_role` | yes |  |
| `reveal_hidden` | yes |  |
| `lastWord_start` | yes |  |
| `lastWord_end` | yes |  |
| `discussion_start` | yes |  |
| `timer_oneMinute` | yes |  |
| `timer_tenSeconds` | yes |  |
| `timer_end` | yes |  |
| `vote_nominate` | yes |  |
| `vote_none_nominees` | yes |  |
| `vote_start` | yes |  |
| `vote_candidate` | yes |  |
| `vote_alibi` | yes |  |
| `vote_tie` | yes |  |
| `vote_defense` | yes |  |
| `vote_revote` | yes |  |
| `vote_allOut` | yes |  |
| `vote_out_one` | yes |  |
| `vote_out_many` | yes |  |
| `vote_out_none` | yes |  |
| `night_soon` | yes |  |
| `win_suicide` | yes |  |
| `win_town` | yes |  |
| `win_mafia` | yes |  |
| `win_maniac` | yes |  |
| `win_draw` | yes | Whisper split «Нічия» into «ні чия» on 4 plain seeds; input «… нікого. Нічия́.» (stress mark U+0301) seed 12 matched |
| `end_roles` | yes |  |

## German (1.12.0)

Recorded on 1 January 2027 with the same program, offline: `src/games/mafia/assets/voice/de/`, the same 73 names, the lines of `src/games/mafia/i18n/de/voice.ts`.

- **A designed voice, nobody's own.** VoiceStudio made it from the description «male, very low pitch, middle-aged» (seed 23); that clip is the reference for all lines. Nobody was cloned.
- **Checked by ear of a machine**: Whisper (large-v3, German) wrote down every file, and all 73 match their lines. `win_suicide` (seed 8) and `courtesan_choose` (seed 42) were taken again. No German speaker has listened to them yet.
- The weights are the same as for Ukrainian, so the same condition holds: fine for a free app without ads, to be made anew for a commercial one.

## English (January 2027)

Recorded on 2 January 2027 in the same way: `src/games/mafia/assets/voice/en/`, the same 73 names, the lines of `src/games/mafia/i18n/en/voice.ts`.

- **Again a designed voice**: «male, very low pitch, middle-aged», seed 25; that clip is the reference for all lines (seed 11). Five lines were too high and were taken from other seeds: `courtesan_choose`, `maniac_choose`, `maniac_wake` (12), `cupid_wake` (14), `timer_end` (15).
- Whisper (large-v3, English) wrote down every file, and all 73 match their lines. Nobody has listened to them yet.
- The same condition as above: fine for a free app without ads.
