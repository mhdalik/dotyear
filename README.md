# DotYear

Dot-matrix year calendar GNOME Shell extension for the GNOME desktop.
12 rows x 31 columns, one dot per day. Filled dots = days gone, dim dots = days ahead.

Port of https://github.com/mhdalik/minimalist-year-calendar

![DotYear desktop screenshot](screenshot.png)


## Installation

### From GNOME Extensions
Search for **DotYear** in the **Extension Manager** app or on [extensions.gnome.org](https://extensions.gnome.org/) and click Install.

### From source
    git clone https://github.com/mhdalik/dotyear.git
    cd dotyear
    ./install.sh

Log out and in once if the extension is not found, then:
    gnome-extensions enable dotyear@mhdalik.github.io
Open settings:
    gnome-extensions prefs dotyear@mhdalik.github.io

## Settings
Dot Color, Dot Opacity (20-255), BG Color, BG Opacity (0-255), BG Corner Radius (0-60), Border (on/off, color, opacity, width),
Size Scale, Position X, Position Y, Reset. Changes apply live.
Size Scale 1.00 is 90% of the Windows app's size. Turn the calendar on or off in Extension Manager.

![DotYear settings screenshot](setting_screenshot.png)

## Uninstall
    gnome-extensions disable dotyear@mhdalik.github.io
    rm -rf ~/.local/share/gnome-shell/extensions/dotyear@mhdalik.github.io
