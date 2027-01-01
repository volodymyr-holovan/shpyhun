"""Builds the self-hosted woff2 fonts from the @fontsource packages.

Run once after updating the font packages:  python scripts/build-fonts.py
Needs fonttools + brotli (pip install fonttools brotli).

- Cyrillic files are kept whole (Ukrainian letters plus No. sign).
- Latin is cut to ASCII plus the punctuation the UI actually prints.
- Alegreya's default figures are old-style (3, 4, 5, 7 and 9 hang below the line). A clock and a score
  need lining ones, and `font-variant-numeric` is reset by every `font:` shorthand, so the digits are
  remapped here; `tabular-nums` still works on top.
"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "node_modules"
OUT = ROOT / "src" / "core" / "assets" / "fonts"
MAFIA = ROOT / "src" / "games" / "mafia" / "assets" / "fonts"
for d in (OUT, MAFIA):
    d.mkdir(parents=True, exist_ok=True)

# ä ö ü ß, and what stands in words German has borrowed (Café, Crème, Smørrebrød): German, and names on any phone.
GERMAN = [ord(c) for c in 'ÄÖÜäöüßéèêëàâáôóòíîçñøåšžč‚']
LATIN_MIN = list(range(0x20, 0x7F)) + GERMAN + [0xA0, 0xAB, 0xB7, 0xBB, 0xD7, 0x2013, 0x2014, 0x2018, 0x2019,
                                         0x201C, 0x201D, 0x201E, 0x2026, 0x2212]


def lining_figures(font):
    glyphs = set(font.getGlyphOrder())
    n = 0
    for table in font["cmap"].tables:
        for code in range(0x30, 0x3A):
            alt = f"{table.cmap.get(code)}.lf"
            if alt in glyphs:
                table.cmap[code] = alt
                n += 1
    assert n, "no lining figures found: the font package changed"


def build(src, out, codepoints=None, axes=None, out_dir=OUT, prepare=None):
    font = TTFont(SRC / src, lazy=False)
    if prepare:
        prepare(font)
    if codepoints is not None:
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["kern", "liga", "locl", "tnum", "ccmp", "mark", "mkmk"]
        opts.name_IDs = ["*"]
        opts.notdef_outline = True
        s = subset.Subsetter(opts)
        s.populate(unicodes=codepoints)
        s.subset(font)
    if axes:
        font = instancer.instantiateVariableFont(font, axes)
    font.flavor = "woff2"
    font.save(out_dir / out)
    print(f"{out:28s} {(out_dir / out).stat().st_size:6d} B")


for weight in (500, 800, 900):
    base = "@fontsource/alegreya-sans/files/alegreya-sans"
    build(f"{base}-cyrillic-{weight}-normal.woff2", f"alegreya-sans-{weight}-cyr.woff2")
    build(f"{base}-latin-{weight}-normal.woff2", f"alegreya-sans-{weight}-lat.woff2", LATIN_MIN, prepare=lining_figures)

# Mafia speaks in the serif sibling.
base = "@fontsource-variable/alegreya/files/alegreya"
build(f"{base}-cyrillic-wght-normal.woff2", "alegreya-900-cyr.woff2", axes={"wght": 900}, out_dir=MAFIA)
build(f"{base}-latin-wght-normal.woff2", "alegreya-900-lat.woff2", LATIN_MIN, {"wght": 900}, MAFIA, lining_figures)

print("total", sum(p.stat().st_size for d in (OUT, MAFIA) for p in d.glob("alegreya*.woff2")), "B")
