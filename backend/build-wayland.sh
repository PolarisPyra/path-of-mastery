#!/bin/sh
set -eu
cd "$(dirname "$0")"
cc -Wall -O2 overlay_wayland.c -o overlay-wayland $(pkg-config --cflags --libs gtk4-layer-shell-0 webkitgtk-6.0)
