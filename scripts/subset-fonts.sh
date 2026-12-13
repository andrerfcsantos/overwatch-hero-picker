#!/usr/bin/env bash
# Regenerates the site's fonts in public/assets/fonts/ from the full fonts in
# fonts/, which only this script reads (they are not deployed). Run it from
# anywhere: `bash scripts/subset-fonts.sh`.
#
# The full Config Condensed files carry Latin Extended, Vietnamese, Greek and
# Cyrillic bits, fractions, stylistic sets and more, none of which the site
# draws. Each font is cut to Basic Latin, Latin-1 (Lúcio, Torbjörn), common
# typographic punctuation, and the few symbols the UI sets in it, and to the
# layout features the browser applies by default plus `tnum`
# (font-variant-numeric: tabular-nums in the new design's toolbar).
#
# If the site starts using a character outside UNICODES below (a new hero's
# name, say), add it here and re-run this. Characters the font never had
# (↻ ⚙ ▸ and friends) fall back to a system font either way.
#
# Needs fonttools with brotli. By default it runs a pinned fonttools through
# uvx; point FONTTOOLS at another `fonttools` command to use something else.
# The subsetter keeps each source's timestamps, so the same inputs and
# fonttools version give byte-identical files.
set -euo pipefail
# FONTTOOLS is expanded unquoted so it can hold a command with arguments; keep
# the brackets in "fonttools[woff]" from being read as a glob.
set -f

FONTTOOLS="${FONTTOOLS:-uvx --from fonttools[woff]==4.69.1 fonttools}"

# Everything in Basic Latin and Latin-1, plus: ı Œ œ ʼ ˆ ˚ ˜ – — ‘ ’ ‚ “ ” „
# • … ‹ › € ™ − (as the portal's fonts), and the symbols the UI sets in
# Config: ← ↑ → ↓ ▲ ▼ ✓
UNICODES="U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02BC,U+02C6,U+02DA,\
U+02DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+20AC,\
U+2122,U+2212,U+2190-2193,U+25B2,U+25BC,U+2713"
FEATURES="kern,liga,calt,ccmp,locl,mark,mkmk,tnum"

FONTS=(
  ConfigCondensedRegular
  ConfigCondensedMedium
  ConfigCondensedSemiBold
  ConfigCondensedBold
  big_noodle_titling-webfont
)

root="$(cd "$(dirname "$0")/.." && pwd)"

for font in "${FONTS[@]}"; do
  src="$root/fonts/$font.woff2"
  dest="$root/public/assets/fonts/$font.woff2"
  $FONTTOOLS subset "$src" \
    --unicodes="$UNICODES" \
    --layout-features="$FEATURES" \
    --flavor=woff2 \
    --output-file="$dest"
  echo "$dest: $(wc -c <"$src") -> $(wc -c <"$dest") bytes"
done
