#!/usr/bin/env bash
# Installs the DotYear (dot-matrix year calendar) GNOME Shell extension for the current user.
set -euo pipefail

UUID="dotyear@mhdalik.github.io"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="$HOME/.local/share/gnome-shell/extensions/$UUID"

mkdir -p "$DEST/schemas"
cp "$SRC"/metadata.json "$SRC"/extension.js "$SRC"/prefs.js "$SRC"/drawing.js "$DEST"/
cp "$SRC"/schemas/*.gschema.xml "$DEST/schemas/"
glib-compile-schemas "$DEST/schemas"

echo "Installed to $DEST"

if gnome-extensions enable "$UUID" 2>/dev/null; then
    echo "Enabled."
else
    echo "Log out and log back in once (required on Wayland for GNOME to discover a new extension),"
    echo "then run:  gnome-extensions enable $UUID"
fi
echo "Settings:   gnome-extensions prefs $UUID"
