# -*- coding: utf-8 -*-
"""Draw "a pelican riding a bicycle" as a flat vector-style poster with Pillow.

Design space is 1600x1200; the canvas is rendered at S=3 supersampling and
downsampled with LANCZOS for clean edges.
"""
import math
import os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

S = 3
W, H = 1600, 1200
W2, H2 = W * S, H * S

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT_DIR, exist_ok=True)
OUT = os.path.join(OUT_DIR, "pelican_on_bicycle.png")

SKY_STOPS = [
    (0.00, (0x6F, 0xBB, 0xE9)),
    (0.30, (0x98, 0xD2, 0xF2)),
    (0.56, (0xCB, 0xE9, 0xF8)),
    (0.76, (0xEE, 0xF2, 0xE5)),
    (1.00, (0xF4, 0xE9, 0xD3)),
]
SUN_CORE = (0xFF, 0xDC, 0x8C)
CLOUD    = (255, 255, 255)
HILL_FAR  = (0xB6, 0xD6, 0xC2)
HILL_NEAR = (0x8F, 0xC0, 0xA4)
HILL_LINE = (0x79, 0xAC, 0x8F)
ROAD      = (0x58, 0x59, 0x63)
ROAD_TOP  = (0x6F, 0x70, 0x7C)
ROAD_LOW  = (0x4B, 0x4C, 0x56)
DASH      = (0xF3, 0xE7, 0xC3)
GRASS     = (0x6F, 0xA8, 0x7C)

TIRE      = (0x2A, 0x2A, 0x32)
TIRE_HI   = (0x44, 0x44, 0x4F)
RIM       = (0xD8, 0xDF, 0xE4)
SPOKE     = (0xB2, 0xBD, 0xC4)
HUB       = (0xE4, 0xEA, 0xEE)
METAL     = (0xC6, 0xCF, 0xD5)
METAL_D   = (0x9C, 0xA6, 0xAD)
CHAIN     = (0x7C, 0x84, 0x8B)

FRAME     = (0x1C, 0x84, 0x88)
FRAME_D   = (0x12, 0x5F, 0x63)
SADDLE    = (0x33, 0x33, 0x3D)
SADDLE_HI = (0x5C, 0x5C, 0x69)

BODY      = (0xFC, 0xF8, 0xF0)
BODY_LINE = (0xC3, 0xB6, 0x9B)
BODY_SH   = (0xDE, 0xD2, 0xBA)
WING      = (0xEE, 0xE4, 0xCF)
WING_HI   = (0xF8, 0xF1, 0xE1)
WING_LINE = (0xCD, 0xC0, 0xA5)
WING_TIP  = (0x3A, 0x3A, 0x44)

BEAK      = (0xF7, 0xA6, 0x2B)
BEAK_D    = (0xD5, 0x7C, 0x10)
BEAK_HI   = (0xFF, 0xC1, 0x62)
POUCH     = (0xFF, 0xC6, 0x60)
POUCH_SH  = (0xEC, 0x9B, 0x2E)

LEG       = (0xEF, 0x8E, 0x2A)
LEG_HI    = (0xF8, 0xA6, 0x48)
LEG_FAR   = (0xC9, 0x72, 0x18)
FOOT      = (0xE1, 0x7A, 0x1C)
FOOT_D    = (0xB9, 0x60, 0x12)
EYE       = (0x26, 0x26, 0x2E)

img = Image.new("RGBA", (W2, H2), (255, 255, 255, 255))


def P(x, y):
    return (x * S, y * S)


class Pen:
    def __init__(self, target):
        self.img = target
        self.d = ImageDraw.Draw(target, "RGBA")

    def ell(self, cx, cy, rx, ry, fill=None, outline=None, width=1.0):
        self.d.ellipse([(cx - rx) * S, (cy - ry) * S, (cx + rx) * S, (cy + ry) * S],
                       fill=fill, outline=outline, width=max(1, int(round(width * S))))

    def poly(self, pts, fill=None, outline=None, width=1.0):
        p = [P(x, y) for x, y in pts]
        if fill is not None:
            self.d.polygon(p, fill=fill)
        if outline is not None:
            self.d.line(p + [p[0]], fill=outline,
                        width=max(1, int(round(width * S))), joint="curve")

    def seg(self, a, b, width, fill, cap=True):
        self.d.line([P(*a), P(*b)], fill=fill, width=max(1, int(round(width * S))))
        if cap:
            for q in (a, b):
                self.ell(q[0], q[1], width / 2.0, width / 2.0, fill=fill)

    def path(self, pts, width, fill, cap=True):
        self.d.line([P(x, y) for x, y in pts], fill=fill,
                    width=max(1, int(round(width * S))), joint="curve")
        if cap:
            for q in (pts[0], pts[-1]):
                self.ell(q[0], q[1], width / 2.0, width / 2.0, fill=fill)


def bez(p0, p1, p2, p3, n=90):
    out = []
    for i in range(n + 1):
        t = i / float(n)
        u = 1.0 - t
        out.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                    u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))
    return out


def _cr(p0, p1, p2, p3, t):
    t2, t3 = t * t, t * t * t
    x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t
               + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
               + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
    y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t
               + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
               + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    return (x, y)


def smooth(pts, closed=True, n=20):
    res = []
    k = len(pts)
    if closed:
        for i in range(k):
            p0, p1 = pts[i - 1], pts[i]
            p2, p3 = pts[(i + 1) % k], pts[(i + 2) % k]
            for j in range(n):
                res.append(_cr(p0, p1, p2, p3, j / float(n)))
    else:
        ext = [pts[0]] + list(pts) + [pts[-1]]
        for i in range(1, len(ext) - 2):
            for j in range(n):
                res.append(_cr(ext[i - 1], ext[i], ext[i + 1], ext[i + 2], j / float(n)))
        res.append(pts[-1])
    return res


def tapered(pts, w0, w1):
    left, right = [], []
    n = len(pts)
    for i, (x, y) in enumerate(pts):
        if i == 0:
            dx, dy = pts[1][0] - x, pts[1][1] - y
        elif i == n - 1:
            dx, dy = x - pts[-2][0], y - pts[-2][1]
        else:
            dx, dy = pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]
        ln = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / ln, dx / ln
        w = (w0 + (w1 - w0) * (i / float(n - 1))) * 0.5
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    return left + right[::-1]


pen = Pen(img)


def clipped(shape_pts, painter, blur=7.0):
    layer = Image.new("RGBA", (W2, H2), (0, 0, 0, 0))
    painter(Pen(layer))
    if blur > 0:
        layer = layer.filter(ImageFilter.GaussianBlur(blur * S))
    mask = Image.new("L", (W2, H2), 0)
    ImageDraw.Draw(mask).polygon([P(x, y) for x, y in shape_pts], fill=255)
    layer.putalpha(ImageChops.multiply(layer.getchannel("A"), mask))
    img.alpha_composite(layer)


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


# ------------------------------------------------------------------ sky
sky = Image.new("RGB", (1, H2))
sx = sky.load()
for y in range(H2):
    t = y / float(H2 - 1)
    col = SKY_STOPS[0][1]
    for i in range(len(SKY_STOPS) - 1):
        t0, c0 = SKY_STOPS[i]
        t1, c1 = SKY_STOPS[i + 1]
        if t0 <= t <= t1:
            col = lerp(c0, c1, (t - t0) / (t1 - t0))
            break
    sx[0, y] = col
img.paste(sky.resize((W2, H2), Image.BICUBIC), (0, 0))

# sun with a smooth falloff
STEPS = 30
for i in range(STEPS):
    t = i / float(STEPS - 1)
    r = 206 - 108 * t
    c = lerp((0xFF, 0xF6, 0xD9), (0xFF, 0xDE, 0x96), t)
    pen.ell(238, 234, r, r, fill=c + (int(8 + 16 * t),))
pen.ell(238, 234, 96, 96, fill=SUN_CORE)
pen.ell(228, 224, 62, 62, fill=(0xFF, 0xE9, 0xAF, 150))


def cloud(cx, cy, s, alpha=238):
    blobs = [(-1.05, 0.18, 0.62), (-0.42, -0.28, 0.86), (0.30, -0.12, 0.72),
             (0.92, 0.16, 0.52), (0.18, 0.34, 0.80), (-0.62, 0.34, 0.60)]
    for dx, dy, r in blobs:
        pen.ell(cx + dx * 100 * s, cy + dy * 100 * s + 6 * s,
                r * 100 * s, r * 76 * s, fill=(206, 227, 241, int(alpha * 0.8)))
    for dx, dy, r in blobs:
        pen.ell(cx + dx * 100 * s, cy + dy * 100 * s,
                r * 100 * s, r * 72 * s, fill=(255, 255, 255, alpha))


cloud(548, 172, 1.02)
cloud(1330, 352, 0.70)
cloud(1006, 108, 0.54, 208)

# ------------------------------------------------------------------ hills
far_pts = [(-40, 966), (110, 862), (270, 900), (455, 828), (640, 886),
           (820, 812), (1000, 878), (1180, 818), (1370, 884), (1540, 840), (1660, 900)]
pen.poly(smooth(far_pts + [(1660, 1080), (-40, 1080)], closed=True, n=18), fill=HILL_FAR)
pen.path(smooth(far_pts, closed=False, n=18), 3, HILL_LINE)

near_pts = [(-40, 1000), (170, 930), (360, 966), (545, 916), (735, 962),
            (925, 908), (1110, 958), (1300, 914), (1480, 962), (1660, 926)]
pen.poly(smooth(near_pts + [(1660, 1090), (-40, 1090)], closed=True, n=18), fill=HILL_NEAR)

# ------------------------------------------------------------------ road
pen.poly([(-40, 970), (1680, 970), (1680, 1240), (-40, 1240)], fill=ROAD)
pen.poly([(-40, 970), (1680, 970), (1680, 1054), (-40, 1054)], fill=(0x62, 0x63, 0x6E))
pen.poly([(-40, 1152), (1680, 1152), (1680, 1240), (-40, 1240)], fill=ROAD_LOW)
pen.seg((-40, 970), (1680, 970), 5, ROAD_TOP)
for i in range(-1, 11):
    x0 = i * 172.0
    pen.poly([(x0, 1108), (x0 + 92, 1108), (x0 + 80, 1128), (x0 - 12, 1128)], fill=DASH)
for x, s in ((70, 1.0), (168, 0.68), (1414, 0.9), (1544, 1.12)):
    for dx, dy, r in ((-14, 0, 12), (0, -9, 16), (15, 1, 11)):
        pen.ell(x + dx * s, 980 + dy * s, r * s, r * 0.55 * s, fill=GRASS)

# ------------------------------------------------------------------ bike layout
RA = (556.0, 876.0)
FA = (1104.0, 876.0)
WRAD = 152.0
BB = (812.0, 916.0)
SEAT = (694.0, 676.0)
HTT = (1050.0, 664.0)
HTB = (1070.0, 736.0)
GRIP = (1152.0, 646.0)
NEAR_PEDAL = (862.0, 894.0)
FAR_PEDAL = (764.0, 940.0)

clipped([(-100, 930), (1700, 930), (1700, 1120), (-100, 1120)],
        lambda p: p.ell(830, 1024, 420, 36, fill=(28, 28, 38, 120)), blur=9)

# far leg + far pedal
far_leg = smooth([(716, 676), (688, 768), (726, 856), (764, 934)], closed=False, n=18)
pen.poly(tapered(far_leg, 22, 11), fill=LEG_FAR)
pen.seg(BB, FAR_PEDAL, 11, METAL_D)
pen.poly([(742, 932), (790, 938), (788, 952), (740, 946)], fill=(0x35, 0x35, 0x3F))
pen.poly([(752, 926), (798, 932), (796, 944), (750, 938)], fill=(0xC9, 0x69, 0x16))


def wheel(cx, cy, r):
    pen.ell(cx, cy, r, r, outline=TIRE, width=17)
    pen.ell(cx, cy, r - 3, r - 3, outline=TIRE_HI, width=2.5)
    pen.ell(cx, cy, r - 21, r - 21, outline=RIM, width=7)
    for i in range(18):
        a = 2 * math.pi * i / 18.0
        pen.seg((cx + math.cos(a) * 22, cy + math.sin(a) * 22),
                (cx + math.cos(a) * (r - 26), cy + math.sin(a) * (r - 26)), 2.2, SPOKE)
    pen.ell(cx, cy, 17, 17, fill=HUB, outline=METAL_D, width=2.5)
    pen.ell(cx, cy, 6, 6, fill=METAL_D)


wheel(RA[0], RA[1], WRAD)
wheel(FA[0], FA[1], WRAD)

# chain: dark and thin, in front of the spokes like a real side view
def dash_line(a, b, dash=10.0, gap=7.0, width=5.0, fill=CHAIN):
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    t = 0.0
    while t < L:
        s = min(t + dash, L)
        pen.seg((a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L),
                (a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L), width, fill)
        t += dash + gap


def mid(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


chain_a = (BB[0] + 6, BB[1] - 41)
chain_b = (RA[0] + 2, RA[1] - 15)
chain_c = (BB[0] + 6, BB[1] + 41)
chain_d = (RA[0] + 2, RA[1] + 15)
pen.seg(chain_a, chain_b, 4.0, (0x88, 0x90, 0x96))
pen.seg(chain_c, chain_d, 4.0, (0x88, 0x90, 0x96))
pen.ell(RA[0], RA[1], 15, 15, outline=METAL_D, width=5)

# frame
pen.seg(RA, SEAT, 15, FRAME)
pen.seg(RA, BB, 15, FRAME)
pen.seg(BB, (SEAT[0] - 4, SEAT[1] - 6), 16, FRAME)
pen.seg(SEAT, HTT, 15, FRAME)
pen.seg(BB, HTB, 17, FRAME)
pen.seg(HTB, HTT, 15, FRAME)
pen.path(bez(HTB, (1096, 796), (1112, 838), FA), 14, FRAME)
pen.seg((SEAT[0] - 2, SEAT[1] - 2), (SEAT[0] - 2, SEAT[1] - 16), 9, METAL_D)

# chainring, crank, near pedal
pen.ell(BB[0], BB[1], 42, 42, outline=METAL, width=8)
pen.ell(BB[0], BB[1], 12, 12, fill=METAL, outline=METAL_D, width=2)
for i in range(5):
    a = 2 * math.pi * i / 5.0
    pen.seg((BB[0] + math.cos(a) * 12, BB[1] + math.sin(a) * 12),
            (BB[0] + math.cos(a) * 38, BB[1] + math.sin(a) * 38), 5, METAL)
pen.seg(BB, NEAR_PEDAL, 11, METAL)
pen.poly([(842, 886), (886, 898), (882, 912), (838, 900)], fill=(0x35, 0x35, 0x3F))

# saddle (kept visible under the bird's belly)
pen.poly([(630, 668), (700, 654), (752, 658), (768, 668), (748, 678), (692, 682), (636, 680)],
         fill=SADDLE)
pen.poly([(634, 666), (700, 656), (748, 660), (744, 666), (698, 664), (638, 673)],
         fill=SADDLE_HI)

# handlebar: flat bar with a grip
pen.seg(HTT, (1046, 632), 14, METAL_D)
pen.seg((1002, 628), (1088, 628), 12, METAL)
pen.seg((1002, 628), (1030, 628), 17, (0x33, 0x33, 0x3D))
pen.ell(1088, 628, 7, 7, fill=METAL_D)

# ------------------------------------------------------------------ pelican: body, neck, head
BODY_PTS = [(534, 566), (556, 508), (614, 474), (698, 476), (766, 510),
            (798, 574), (788, 636), (714, 666), (632, 666), (568, 636), (538, 600)]
body_poly = smooth(BODY_PTS, closed=True, n=20)

# tail fan
for tip_pt in ((488, 566), (470, 598), (484, 630)):
    seg_pts = smooth([(556, 606), (522, (600 + tip_pt[1]) / 2.0 - 6), tip_pt], closed=False, n=14)
    pen.poly(tapered(seg_pts, 46, 18), fill=(0xE9, 0xDC, 0xC2), outline=(0xCF, 0xC2, 0xA4), width=2.2)

neck = smooth([(764, 502), (800, 458), (788, 412), (818, 366), (856, 340)], closed=False, n=24)
head_c = (882.0, 320.0)
neck_poly = tapered(neck, 78, 44)

# union outline pass, then flat fills -> one continuous silhouette
pen.poly(neck_poly, fill=BODY_LINE, outline=BODY_LINE, width=3.5)
pen.ell(head_c[0], head_c[1], 50, 46, fill=BODY_LINE, outline=BODY_LINE, width=4)
pen.poly(body_poly, fill=BODY_LINE, outline=BODY_LINE, width=4)
pen.poly(neck_poly, fill=BODY)
pen.ell(head_c[0], head_c[1], 50, 46, fill=BODY)
pen.poly(body_poly, fill=BODY)

# shading
clipped(body_poly, lambda p: p.ell(742, 700, 242, 106, fill=(120, 102, 70, 66)), blur=9)
clipped(body_poly, lambda p: p.ell(596, 496, 86, 118, fill=(255, 255, 255, 122)), blur=11)
clipped(body_poly, lambda p: p.ell(806, 462, 82, 52, fill=(120, 102, 70, 34)), blur=9)

# folded wing lying along the flank
wing_poly = smooth([(792, 542), (752, 556), (706, 578), (662, 604), (628, 630), (610, 652),
                    (620, 666), (650, 660), (686, 648), (722, 628), (752, 598), (778, 568)],
                   closed=True, n=16)
pen.poly(wing_poly, fill=(0xEF, 0xE4, 0xCC), outline=(0xBB, 0xAC, 0x8C), width=2.8)
for a, b, m in (((786, 556), (642, 644), (704, 604)),
                ((776, 574), (634, 656), (694, 620))):
    pen.path(smooth([a, m, b], closed=False, n=14), 2.6, (0xCB, 0xBE, 0xA1))
pen.path(smooth([(788, 546), (740, 566), (700, 588)], closed=False, n=12), 2.6, (0xD8, 0xCB, 0xAD))

# beak: upper mandible
upper = [(924, 292), (996, 294), (1070, 314), (1140, 340), (1152, 356),
         (1136, 362), (1064, 342), (994, 324), (924, 328)]
pen.poly(smooth(upper, closed=True, n=8), fill=BEAK, outline=BEAK_D, width=3)
pen.path(smooth([(936, 304), (1008, 308), (1082, 326), (1140, 348)], closed=False, n=16), 4, BEAK_HI)

# pouch
pouch = [(926, 328), (956, 372), (1000, 416), (1046, 428), (1100, 402),
         (1140, 358), (1084, 346), (1008, 332)]
pen.poly(smooth(pouch, closed=True, n=10), fill=POUCH, outline=BEAK_D, width=3)
pen.path(smooth([(948, 354), (996, 392), (1048, 404)], closed=False, n=16), 3, POUCH_SH)
pen.path(smooth([(966, 338), (1010, 362), (1056, 370)], closed=False, n=16), 2.5, POUCH_SH)
pen.path(smooth([(940, 326), (1004, 332), (1074, 346)], closed=False, n=14), 2.5, BEAK_D)

# eye
pen.ell(902, 300, 12.5, 12.5, fill=EYE)
pen.ell(897, 295, 4.4, 4.4, fill=(255, 255, 255))
pen.ell(908, 306, 2.1, 2.1, fill=(255, 255, 255, 180))
pen.path(smooth([(886, 281), (904, 273), (922, 281)], closed=False, n=12), 3, BODY_LINE)

# ------------------------------------------------------------------ near leg + foot
near_leg = smooth([(786, 672), (826, 748), (840, 818), (858, 884)], closed=False, n=20)
pen.poly(tapered(near_leg, 24, 12), fill=LEG)
pen.poly(tapered(smooth([(790, 676), (828, 752), (842, 820)], closed=False, n=16), 14, 7),
         fill=LEG_HI)
pen.ell(830, 760, 12, 12, fill=LEG)
pen.poly([(848, 872), (892, 876), (908, 888), (896, 904), (850, 898)], fill=FOOT)
for ux, uy in ((892, 878), (901, 888), (894, 900)):
    pen.path([(856, 890), (ux, uy)], 2.2, FOOT_D)
pen.path(smooth([(854, 880), (886, 882), (902, 890)], closed=False, n=10), 2.5, FOOT_D)

# ------------------------------------------------------------------ accents
for a, b, w in (((46, 690), (198, 690), 9), ((18, 744), (132, 744), 7),
                ((286, 600), (378, 600), 7), ((112, 566), (198, 566), 5)):
    pen.seg(a, b, w, (255, 255, 255, 100))
for cx, cy, r in ((394, 1000, 11), (356, 1012, 7), (424, 1016, 6)):
    pen.ell(cx, cy, r, r * 0.8, fill=(240, 236, 225, 130))

final = img.convert("RGB").resize((W, H), Image.LANCZOS)
final.save(OUT, "PNG", optimize=True)
print("saved", OUT, final.size)