#!/bin/bash
# Removes the Keyframe Kit panel from After Effects (Mac).
EXT="$HOME/Library/Application Support/Adobe/CEP/extensions"
rm -rf "$EXT/com.keyframekit.ae" "$EXT/com.cachekit.ae"
echo "Keyframe Kit removed. Restart After Effects."
[ "$KFK_TEST" = "1" ] || read -r -p "Press Enter to close."
exit 0
