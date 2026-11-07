"""Draws the six sample diagrams used by the "Try an example" gallery and as the start of the evaluation set.

    python eval/make_examples.py            (run from apps/api; writes PNGs into ../web/public/examples)

Every number in the drawings matches eval/labels.json, so the evaluation knows the right answers.
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / "web" / "public" / "examples"
W, H = 900, 560
INK, SOFT, FILL, ACC = (28, 34, 30), (150, 150, 140), (214, 226, 210), (124, 48, 71)
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(size, bold=False):
    try:
        return ImageFont.truetype(BOLD if bold else FONT, size)
    except OSError:
        return ImageFont.load_default()


def canvas(title):
    im = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(im)
    d.text((W / 2, 34), title, fill=INK, font=font(30, True), anchor="mm")
    return im, d


def arrow(d, x1, y1, x2, y2, color=INK, w=4, head=16):
    d.line([(x1, y1), (x2, y2)], fill=color, width=w)
    a = math.atan2(y2 - y1, x2 - x1)
    d.polygon([(x2, y2), (x2 - head * math.cos(a - 0.4), y2 - head * math.sin(a - 0.4)),
               (x2 - head * math.cos(a + 0.4), y2 - head * math.sin(a + 0.4))], fill=color)


def zigzag(d, x1, y, x2, coils=10, amp=22, w=4):
    pts = [(x1, y), (x1 + 25, y)]
    span = (x2 - x1 - 50) / coils
    for i in range(coils):
        pts.append((x1 + 25 + span * (i + 0.5), y + (amp if i % 2 else -amp)))
    pts += [(x2 - 25, y), (x2, y)]
    d.line(pts, fill=INK, width=w, joint="curve")


def incline():
    im, d = canvas("Block on an incline")
    x0, y0, x1, y1 = 120, 470, 760, 470
    ang = math.radians(30)
    top = (x1, y1 - (x1 - x0) * math.tan(ang))
    d.polygon([(x0, y0), (x1, y1), (x1, top[1])][:0] or [(x0 + 40, y0), (x1, y1), (x1, y1 - (x1 - x0 - 40) * math.tan(ang))], outline=INK, fill=(238, 238, 230))
    bx, by0 = x0 + 40, y0
    slope = ang
    # block sitting on the slope
    t = 330
    px, py = bx + t * math.cos(slope), by0 - t * math.sin(slope)
    ux, uy = math.cos(slope), -math.sin(slope)
    nx, ny = -math.sin(slope), -math.cos(slope)
    w_, h_ = 120, 80
    c = [(px - ux * w_ / 2, py - uy * w_ / 2), (px + ux * w_ / 2, py + uy * w_ / 2)]
    pts = [c[0], c[1], (c[1][0] + nx * h_, c[1][1] + ny * h_), (c[0][0] + nx * h_, c[0][1] + ny * h_)]
    d.polygon(pts, fill=FILL, outline=INK)
    cx, cy = px + nx * h_ / 2, py + ny * h_ / 2
    d.text((cx, cy), "m = 5 kg", fill=INK, font=font(26, True), anchor="mm")
    d.arc((bx - 90, by0 - 90, bx + 90, by0 + 90), -30, 0, fill=ACC, width=4)
    d.text((bx + 150, by0 - 22), "θ = 30°", fill=ACC, font=font(28, True), anchor="mm")
    d.text((230, 150), "friction coefficient", fill=INK, font=font(24), anchor="mm")
    d.text((230, 190), "μ = 0.2", fill=INK, font=font(30, True), anchor="mm")
    return im


def pendulum():
    im, d = canvas("Simple pendulum")
    px, py, L = 450, 90, 340
    d.line([(300, py), (600, py)], fill=INK, width=8)
    for x in range(300, 600, 22):
        d.line([(x, py), (x - 14, py - 18)], fill=SOFT, width=3)
    th = math.radians(25)
    bx, by = px + L * math.sin(th), py + L * math.cos(th)
    d.line([(px, py), (px, py + L + 40)], fill=SOFT, width=2)
    d.line([(px, py), (bx, by)], fill=INK, width=4)
    d.ellipse((bx - 36, by - 36, bx + 36, by + 36), fill=FILL, outline=INK, width=3)
    d.text((bx, by), "2 kg", fill=INK, font=font(22, True), anchor="mm")
    d.arc((px - 200, py - 200, px + 200, py + 200), 65, 90, fill=ACC, width=4)
    d.text((px + 38, py + 232), "25°", fill=ACC, font=font(28, True), anchor="mm")
    d.text((px + 215, py + 120), "L = 1.5 m", fill=INK, font=font(28, True), anchor="mm")
    d.text((px - 150, py + L + 70), "released from rest", fill=SOFT, font=font(22), anchor="mm")
    return im


def projectile():
    im, d = canvas("Projectile motion")
    gy = 450
    d.line([(60, gy), (850, gy)], fill=INK, width=5)
    v, a, g = 20.0, math.radians(40), 9.81
    T = 2 * v * math.sin(a) / g
    R = v * v * math.sin(2 * a) / g
    sc = 700 / R
    pts = []
    for i in range(61):
        t = T * i / 60
        pts.append((90 + v * math.cos(a) * t * sc, gy - (v * math.sin(a) * t - 0.5 * g * t * t) * sc))
    d.line(pts, fill=ACC, width=4)
    d.ellipse((90 - 14, gy - 14, 90 + 14, gy + 14), fill=FILL, outline=INK, width=3)
    arrow(d, 90, gy, 90 + 110 * math.cos(a), gy - 110 * math.sin(a), INK)
    d.text((250, gy - 130), "v₀ = 20 m/s", fill=INK, font=font(28, True), anchor="mm")
    d.arc((90 - 60, gy - 60, 90 + 60, gy + 60), -40, 0, fill=ACC, width=4)
    d.text((235, gy - 30), "θ = 40°", fill=ACC, font=font(26, True), anchor="mm")
    d.text((450, gy + 50), "launched from the ground (h = 0 m)", fill=INK, font=font(24), anchor="mm")
    return im


def spring():
    im, d = canvas("Mass on a spring")
    fy, wall = 380, 110
    d.line([(wall, 150), (wall, fy)], fill=INK, width=8)
    for y in range(160, fy, 26):
        d.line([(wall, y), (wall - 18, y + 16)], fill=SOFT, width=3)
    d.line([(wall, fy), (840, fy)], fill=INK, width=4)
    rest, A = 480, 150
    bx = rest + A
    zigzag(d, wall, fy - 40, bx - 75)
    d.rectangle((bx - 75, fy - 80, bx + 75, fy), fill=FILL, outline=INK, width=3)
    d.text((bx, fy - 40), "m = 2 kg", fill=INK, font=font(24, True), anchor="mm")
    d.line([(rest, 170), (rest, fy + 14)], fill=SOFT, width=2)
    d.text((rest, fy + 34), "rest position", fill=SOFT, font=font(22), anchor="mm")
    arrow(d, bx, 210, rest + 4, 210, ACC)
    d.text(((bx + rest) / 2, 180), "A = 0.3 m", fill=ACC, font=font(26, True), anchor="mm")
    d.text((290, 250), "k = 80 N/m", fill=INK, font=font(28, True), anchor="mm")
    d.text((450, fy + 85), "pulled back by A, then released (no friction)", fill=INK, font=font(23), anchor="mm")
    return im


def atwood():
    im, d = canvas("Atwood machine")
    cx, cy, r = 450, 140, 52
    d.line([(cx - 90, 70), (cx + 90, 70)], fill=INK, width=8)
    d.line([(cx, 70), (cx, cy - r)], fill=INK, width=4)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(238, 238, 230), outline=INK, width=4)
    d.ellipse((cx - 7, cy - 7, cx + 7, cy + 7), fill=INK)
    lx, rx = cx - r, cx + r
    d.line([(lx, cy), (lx, 380)], fill=INK, width=3)
    d.line([(rx, cy), (rx, 290)], fill=INK, width=3)
    d.rectangle((lx - 95, 380, lx + 95, 470), fill=FILL, outline=INK, width=3)
    d.text((lx, 425), "m₁ = 3 kg", fill=INK, font=font(26, True), anchor="mm")
    d.rectangle((rx - 62, 290, rx + 62, 350), fill=FILL, outline=INK, width=3)
    d.text((rx, 320), "m₂ = 1 kg", fill=INK, font=font(23, True), anchor="mm")
    d.text((cx, 510), "ideal pulley and string, released from rest", fill=SOFT, font=font(22), anchor="mm")
    return im


def chart():
    im, d = canvas("Hours studied per day")
    days, vals = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], [2, 3, 1, 4, 3, 5, 2]
    x0, y0, x1, y1 = 130, 470, 840, 110
    d.line([(x0, y0), (x1, y0)], fill=INK, width=3)
    d.line([(x0, y0), (x0, y1)], fill=INK, width=3)
    for v in range(0, 6):
        y = y0 - v * (y0 - y1) / 5
        d.line([(x0 - 8, y), (x0, y)], fill=INK, width=3)
        d.text((x0 - 20, y), str(v), fill=INK, font=font(22), anchor="rm")
        if v:
            d.line([(x0, y), (x1, y)], fill=(225, 225, 218), width=1)
    d.text((50, 290), "Hours", fill=INK, font=font(22), anchor="mm")
    bw = 56
    for i, (dname, v) in enumerate(zip(days, vals)):
        cx = x0 + 60 + i * 95
        top = y0 - v * (y0 - y1) / 5
        d.rectangle((cx - bw / 2, top, cx + bw / 2, y0), fill=(72, 140, 98))
        d.text((cx, top - 16), str(v), fill=INK, font=font(22, True), anchor="mm")
        d.text((cx, y0 + 26), dname, fill=INK, font=font(22), anchor="mm")
    return im


EXAMPLES = {"incline": incline, "pendulum": pendulum, "projectile": projectile, "spring": spring, "atwood": atwood, "chart": chart}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, fn in EXAMPLES.items():
        fn().save(OUT / f"{name}.png", optimize=True)
        print("wrote", OUT / f"{name}.png")
