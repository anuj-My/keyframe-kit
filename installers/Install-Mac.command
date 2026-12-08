#!/bin/bash
# Keyframe Kit installer for After Effects (Mac). Also clears the download flag on the Premiere plugin.
# Set KFK_TEST=1 to skip `defaults` and the final prompt (used by the automated test).
cd "$(dirname "$0")" || exit 1

if [ ! -f "ae-cep/CSXS/manifest.xml" ]; then
  echo "Could not find the ae-cep folder. Unzip everything first and keep this file next to it."
  [ "$KFK_TEST" = "1" ] || read -r -p "Press Enter to close."
  exit 1
fi

echo "Installing Keyframe Kit..."

# Allow unsigned panels (PlayerDebugMode) for current and upcoming After Effects versions.
if [ "$KFK_TEST" != "1" ]; then
  for v in 9 10 11 12 13 14 15 16; do
    defaults write com.adobe.CSXS.$v PlayerDebugMode 1
  done
  killall cfprefsd 2>/dev/null
fi

EXT="$HOME/Library/Application Support/Adobe/CEP/extensions"
DEST="$EXT/com.keyframekit.ae"
mkdir -p "$EXT"
# Remove the old CacheKit panel (Keyframe Kit replaces it) and any previous copy.
rm -rf "$EXT/com.cachekit.ae" "$DEST"
if ! cp -R ae-cep "$DEST"; then
  echo "Copy failed. Quit After Effects and run this again."
  exit 1
fi

# Remove the "downloaded from the internet" flag so the panels can load.
xattr -dr com.apple.quarantine "$DEST" 2>/dev/null
xattr -dr com.apple.quarantine premiere-uxp 2>/dev/null

echo ""
echo "Done!"
echo "Quit After Effects fully (Cmd+Q), reopen it, then open Window > Extensions > Keyframe Kit"
echo ""
[ "$KFK_TEST" = "1" ] || read -r -p "Press Enter to close."
exit 0
