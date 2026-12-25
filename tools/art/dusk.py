import math
import sys


def linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def channel(c):
    c = max(0, min(1, c))
    return round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055))


def to_lab(colour):
    r, g, b = [linear(int(colour[i : i + 2], 16)) for i in (1, 3, 5)]
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (
        0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
    )


def to_hex(L, a, b):
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return "#%02x%02x%02x" % (
        channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        channel(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
    )


def dusk(colour, target=280, pull=0.35, chroma=0.62, floor=0.035):
    L, a, b = to_lab(colour)
    c = math.hypot(a, b)
    hue = math.degrees(math.atan2(b, a)) % 360
    if c < 0.03:
        hue, c = target, floor
    else:
        hue += (((target - hue + 180) % 360) - 180) * pull
        c = max(c * chroma, floor)
    angle = math.radians(hue)
    return to_hex(0.16 + 0.52 * L, c * math.cos(angle), c * math.sin(angle))


if __name__ == "__main__":
    for colour in sys.argv[1:]:
        print(colour, dusk(colour))
