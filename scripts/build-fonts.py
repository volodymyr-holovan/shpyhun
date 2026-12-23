"""Builds the self-hosted woff2 fonts in src/assets/fonts/ from the @fontsource packages.

Run once after updating the font packages:  python scripts/build-fonts.py
Needs fonttools + brotli (pip install fonttools brotli).

- Cyrillic files are kept whole (Ukrainian letters plus No. sign), axes trimmed to the weights the CSS uses.
- Latin is cut to ASCII plus the punctuation the UI actually prints.
- Sofia Sans draws lowercase Cyrillic in Bulgarian forms (т like m, в like b) and keeps the forms
  Ukrainian readers expect behind `locl` for another language only. Lowercase is remapped to them, so
  no CSS and no browser support is needed. Capitals stay as they were: the posters are built on them.
"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "node_modules" / "@fontsource-variable"
OUT = ROOT / "src" / "core" / "assets" / "fonts"
OUT.mkdir(parents=True, exist_ok=True)

LATIN_MIN = list(range(0x20, 0x7F)) + [0xA0, 0xAB, 0xB7, 0xBB, 0xD7, 0x2013, 0x2014, 0x2018, 0x2019,
                                         0x201C, 0x201D, 0x201E, 0x2026, 0x2192, 0x2212, 0x2265]


def familiar_lowercase(font):
    glyphs = set(font.getGlyphOrder())
    n = 0
    for table in font["cmap"].tables:
        for code, name in list(table.cmap.items()):
            alt = f"{name}.loclRUS"
            if chr(code).islower() and alt in glyphs:
                table.cmap[code] = alt
                n += 1
    assert n, "no localised lowercase found: the font package changed"


def build(src, out, axes, codepoints=None, out_dir=OUT, prepare=None):
    font = TTFont(SRC / src, lazy=False)
    if prepare:
        prepare(font)
    if codepoints is not None:
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["kern", "liga", "locl", "tnum", "case", "ccmp", "mark", "mkmk"]
        opts.name_IDs = ["*"]
        opts.notdef_outline = True
        s = subset.Subsetter(opts)
        s.populate(unicodes=codepoints)
        s.subset(font)
    font = instancer.instantiateVariableFont(font, axes)
    font.flavor = "woff2"
    font.save(out_dir / out)
    print(f"{out:40s} {(out_dir / out).stat().st_size:6d} B")


build("sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-cyrillic-wght-normal.woff2",
      "sofia-cyr.woff2", {"wght": (700, 1000)}, prepare=familiar_lowercase)
build("sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-wght-normal.woff2",
      "sofia-lat.woff2", {"wght": (700, 1000)}, LATIN_MIN)
build("geologica/files/geologica-cyrillic-shrp-normal.woff2",
      "geologica-cyr.woff2", {"wght": (400, 800)})
build("geologica/files/geologica-latin-full-normal.woff2",
      "geologica-lat.woff2", {"wght": (400, 800), "CRSV": 0, "slnt": 0}, LATIN_MIN)

# Mafia's display face: Playfair Display, roman only, the heavy end of the axis.
MAFIA = ROOT / "src" / "games" / "mafia" / "assets" / "fonts"
MAFIA.mkdir(parents=True, exist_ok=True)
build("playfair-display/files/playfair-display-cyrillic-wght-normal.woff2",
      "playfair-cyr.woff2", {"wght": (600, 900)}, out_dir=MAFIA)
build("playfair-display/files/playfair-display-latin-wght-normal.woff2",
      "playfair-lat.woff2", {"wght": (600, 900)}, LATIN_MIN, out_dir=MAFIA)

print("total", sum(p.stat().st_size for d in (OUT, MAFIA) for p in d.glob("*.woff2")), "B")
