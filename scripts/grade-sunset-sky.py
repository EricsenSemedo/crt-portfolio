#!/usr/bin/env python3
"""Colours the sky picture as late dusk: a low orange band by the sun, rose above it, then dusky blue.

The clouds keep their shapes. Start from Poly Haven's tonemapped picture, never from a graded one:
    python3 scripts/grade-sunset-sky.py industrial_sunset_02_puresky.webp public/environments/sunset-4k.webp
Needs numpy and Pillow.
"""
import sys

import numpy as np
from PIL import Image

# The column of the sun in the picture, 0 to 1, and how far its warmth reaches to each side, in turns.
SUN_COLUMN = 0.6
REACH = 0.13
# Height above the horizon in degrees, then the colour toward the sun and away from it. The site shows
# the sky at 0.27 of these (backgroundIntensity).
HEIGHTS = (0, 6, 10, 14, 22, 40)
SUNWARD = ('#ff8a3c', '#ff9148', '#f68d56', '#d07c74', '#806c92', '#3d4c78')
AWAY = ('#c07e6c', '#b87a72', '#9c7280', '#7a6c8c', '#506090', '#33456f')
# How strongly the clouds stand out.
CLOUDS = 1.8


def linear(value):
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def display(value):
    value = np.clip(value, 0, 1)
    return np.where(value <= 0.0031308, value * 12.92, 1.055 * value ** (1 / 2.4) - 0.055)


def column(colors, heights):
    table = linear(np.array([[int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)] for c in colors]))
    return np.stack([np.interp(heights, HEIGHTS, table[:, channel]) for channel in range(3)], -1)


source, target = sys.argv[1:]
picture = Image.open(source).convert('RGB')
width, height = picture.size
light = linear(np.asarray(picture, np.float32) / 255) @ np.array([0.2126, 0.7152, 0.0722], np.float32)
# The clouds alone: each place against the broad light round it.
small = Image.fromarray(light.astype(np.float32)).resize((64, 32), Image.BOX).resize((width, height), Image.BICUBIC)
clouds = np.clip(light / np.maximum(np.asarray(small), 0.02) ** CLOUDS, 0.3, 1.7)[..., None]

heights = 90 - (np.arange(height) + 0.5) / height * 180
away = np.abs((np.arange(width) + 0.5) / width - SUN_COLUMN)
away = np.minimum(away, 1 - away)
warmth = np.exp(-(away / REACH) ** 2)[None, :, None]
colors = column(SUNWARD, heights)[:, None] * warmth + column(AWAY, heights)[:, None] * (1 - warmth)
graded = display(colors * clouds)
# A little noise keeps the soft bands from showing steps.
graded += np.random.default_rng(1).normal(0, 0.004, (height, width, 1))
Image.fromarray((np.clip(graded, 0, 1) * 255 + 0.5).astype(np.uint8)).save(target, quality=82, method=6)
