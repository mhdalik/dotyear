# DotYear

Dot-matrix year calendar GNOME Shell extension for the GNOME desktop.
12 rows x 31 columns, one dot per day. Filled dots = days gone, dim dots = days ahead.

Port of https://github.com/mhdalik/minimalist-year-calendar

## Requirements
GNOME Shell 45 - 50 (Ubuntu 24.04 and newer). Wayland or X11.

## Install
    ./install.sh
Log out and in once if the extension is not found, then:
    gnome-extensions enable dotyear@mhdalik.github.io
Open settings:
    gnome-extensions prefs dotyear@mhdalik.github.io

## Settings (same as the Windows app)
Dot Color, Dot Opacity (20-255), BG Color, BG Opacity (0-255), BG Corner Radius (0-60), Border (on/off, color, opacity, width),
Size Scale, Position X, Position Y, Reset. Changes apply live.
Size Scale 1.00 is 90% of the Windows app's size. Turn the calendar on or off in Extension Manager.

## Uninstall
    gnome-extensions disable dotyear@mhdalik.github.io
    rm -rf ~/.local/share/gnome-shell/extensions/dotyear@mhdalik.github.io
