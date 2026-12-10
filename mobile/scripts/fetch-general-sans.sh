#!/bin/sh
# Fetches General Sans (Medium, Semibold) from Fontshare into assets/fonts/licensed/.
#
# Licence: ITF Free Font License v2.0 (https://www.fontshare.com/licenses/itf-ffl).
#   §01 permits embedding the font in our own mobile application.
#   §02 forbids redistributing the font files through a repository or public server,
#       and forbids modifying, subsetting or converting them.
# So the official, unmodified OTF files are downloaded at install time and are git-ignored.
# Never commit them. See docs/UX_SPEC.md §2.
set -eu
cd "$(dirname "$0")/.."
DEST=assets/fonts/licensed
if [ -f "$DEST/GeneralSans-Medium.otf" ] && [ -f "$DEST/GeneralSans-Semibold.otf" ]; then
  echo "General Sans already present in $DEST"
  exit 0
fi
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
curl -fsSL --retry 2 -o "$TMP/gs.zip" "https://api.fontshare.com/v2/fonts/download/general-sans"
unzip -q -j "$TMP/gs.zip" "GeneralSans_Complete/Fonts/OTF/GeneralSans-Medium.otf" "GeneralSans_Complete/Fonts/OTF/GeneralSans-Semibold.otf" -d "$TMP/out"
mkdir -p "$DEST"
cp "$TMP/out/GeneralSans-Medium.otf" "$TMP/out/GeneralSans-Semibold.otf" "$DEST/"
echo "General Sans fetched into $DEST"
