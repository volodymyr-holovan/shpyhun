# «Мафія» card art: requirements

Every role card is one scene from the same city at night, «Місто після опівночі».
The cards are illustrations, not icons: each one tells who you are at a glance,
even before the name.

## Format
- Artboard 600 × 900 pt (2:3, portrait). Export 900 × 1350 px, delivered as WebP (q≈82, ≤ 260 KB).
- The bottom 22 % is reserved for the role name (set in HTML over a dark fade): nothing
  important there, darker values only.
- The subject sits in the middle band (25–78 % of the height); the top 20 % is sky / ceiling, calm.

## Palette (exact)
| token | hex | use |
|---|---|---|
| asphalt | #07090d | deepest shadow, silhouettes |
| night | #0e141b | sky, walls in shadow |
| steel-1 | #18222d | far planes |
| steel-2 | #263443 | mid planes |
| fog | #4b5b6b | haze, distant edges |
| sodium | #e39a3a | the light source and its pools |
| sodium-hi | #ffd596 | hot centres, rim light on edges |
| paper | #e9dfca | rare highlights (shirt collar, paper) |
| blood | #b01423 | the ONE red accent per card |

## Light
- One motivated light source per scene (street lamp, window, desk lamp, neon, headlights).
- Hard cone + soft glow (Gaussian blur) + a pool on the ground. Everything else falls into blue-black.
- Figures are read by rim light (a thin warm edge on the side facing the source), not by fill.

## Depth (always four planes)
1. Sky / far skyline: flat, low contrast (night / steel-1).
2. Mid architecture: windows, cornices, brick or plaster detail (steel-2, some lit windows).
3. Foreground subject: figure or key objects, near-black with rim light.
4. Atmosphere over everything: rain streaks, fog bands, light cone, vignette, film grain.

## Figures
- Adult proportions (head ≈ 1/7.5 of the height), believable posture and weight.
- Faces are never drawn in detail: shadowed by a hat brim, turned away, or backlit.
- Hands are gloved, in pockets, or holding one object in a simple, readable grip.
- Clothing of the late 1940s–50s European city: overcoats, trench coats, felt hats, caps.

## Never
- No text, letters, numbers, logos, flags, real places, real brands, real people.
- No gore, no blood pools, no weapon aimed at the viewer, no corpses.
- No depiction of self-harm (the Suicide card shows a man who calmly awaits the verdict).
- No sexualisation (the «Путана» card: an elegant woman in an evening dress, seen in profile).
- No red-cross emblem (protected sign): the Doctor's red is a lamp over the door.
- No clichés that look like a template: no flat icons, no emoji, no stock gradients.

## Scenes
| role | scene | red accent |
|---|---|---|
| Мирний житель | tenement courtyard, lit windows, a man in a cap with an umbrella walking home | geranium in one window |
| Мафія | black sedan at the curb, two men in long coats and hats under a lamp | cigarette ember |
| Дон мафії | dark study, blinds striping the light, a man in a wingback chair, smoke | ring stone |
| Комісар | office, desk lamp cone, the commissar over a city map pinned with photos | thread between the pins |
| Лікар | hospital doorway at night, a doctor with a leather bag | the lamp over the door |
| Путана | hotel entrance, abstract neon tubes, a woman with a stole in profile | the dress |
| Самогубець | interrogation room, one hanging lamp, a calm man at a bare table, empty chair | a single playing card |
| Купідон | two people under one umbrella on a bridge, from behind | a scarf joining them |
| Маніяк | alley, a long shadow on a brick wall, the figure barely there | scarf |
| Охоронець | a broad man before a lit doorway, arms crossed | tie |
| Камікадзе | close-up in a dark bar, a man lights a cigarette from a match cupped in his hands, a calm half-smile; the flame is the only light; no explosives, no weapons | the match head at the flame's root |
| Сержант | a young patrolman (peaked cap, belted greatcoat) shines his torch down a wet street beside a cast-iron police call post (no text) | the lamp on the call post |
| Журналіст | a reporter in a trench coat raises a press camera; the flash bulb is the light and freezes the rain; his hard shadow on the wall | a pencil behind his ear |
| Card back | the city skyline, one window lit | — |

## Quality gate (each card)
1. Read at 120 px wide: the role is still recognisable by silhouette.
2. No illogical detail: shadows fall away from the light, reflections under their objects,
   rain consistent in angle, perspective lines meet, hands and feet attached and plausible.
3. One red accent only; one light source only.
4. Checked at full size for jaggies, stray paths, gaps between shapes.
