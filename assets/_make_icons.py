#!/usr/bin/env python3
"""작전 본부(HQ) 앱 아이콘 생성 — 딥 다크 배경 + 블루→퍼플 'HQ' + 에메랄드 포인트."""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

S = 2048                      # 작업 해상도 (다운샘플)
OUT = os.path.dirname(os.path.abspath(__file__))
BG = (11, 15, 23)             # #0b0f17
BLUE = (59, 130, 246)         # #3b82f6
PURPLE = (168, 85, 247)
EMERALD = (52, 211, 153)
FONT = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"


def radial(size, center, radius, color, peak):
    """부드러운 방사형 글로우 레이어."""
    layer = Image.new("RGBA", (size, size), color + (0,))
    d = ImageDraw.Draw(layer)
    steps = 90
    for i in range(steps, 0, -1):
        t = i / steps
        r = radius * t
        a = int(peak * (1 - t) ** 2.1)
        d.ellipse([center[0] - r, center[1] - r, center[0] + r, center[1] + r], fill=color + (a,))
    return layer.filter(ImageFilter.GaussianBlur(size * 0.02))


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


base = Image.new("RGB", (S, S), BG)

# 은은한 대각선 톤
tone = Image.new("RGB", (S, S))
td = ImageDraw.Draw(tone)
for y in range(S):
    for_x = y / S
    td.line([(0, y), (S, y)], fill=lerp((11, 15, 23), (15, 21, 33), for_x))
base = Image.blend(base, tone, 0.9).convert("RGBA")

# 글로우
base = Image.alpha_composite(base, radial(S, (int(S * 0.30), int(S * 0.26)), int(S * 0.62), BLUE, 78))
base = Image.alpha_composite(base, radial(S, (int(S * 0.76), int(S * 0.79)), int(S * 0.58), PURPLE, 66))
base = Image.alpha_composite(base, radial(S, (int(S * 0.80), int(S * 0.20)), int(S * 0.30), EMERALD, 26))

# ── 심볼 마스크 ('HQ' + 에메랄드 점) ─────────────────────────
mask = Image.new("L", (S, S), 0)
md = ImageDraw.Draw(mask)
text = "HQ"
size = int(S * 0.47)
font = ImageFont.truetype(FONT, size)
# 자간을 살짝 좁혀 단단하게
bbox = md.textbbox((0, 0), text, font=font)
tracking = int(size * -0.045)
w = (bbox[2] - bbox[0]) + tracking
x = (S - w) // 2 - bbox[0]
y = (S - (bbox[3] - bbox[1])) // 2 - bbox[1] - int(S * 0.015)
for ch in text:
    md.text((x, y), ch, font=font, fill=255)
    x += md.textlength(ch, font=font) + tracking

# 그라데이션 (블루 → 퍼플)
grad = Image.new("RGB", (S, S))
gd = ImageDraw.Draw(grad)
gx0, gx1 = int(S * 0.26), int(S * 0.74)
for px in range(S):
    t = min(1.0, max(0.0, (px - gx0) / max(1, (gx1 - gx0))))
    gd.line([(px, 0), (px, S)], fill=lerp(BLUE, PURPLE, t ** 1.05))

# 외곽 글로우
glow = mask.filter(ImageFilter.GaussianBlur(S * 0.035))
glow_layer = Image.new("RGBA", (S, S), BLUE + (0,))
glow_layer.putalpha(glow.point(lambda v: int(v * 0.55)))
base = Image.alpha_composite(base, glow_layer)

sym = grad.convert("RGBA")
sym.putalpha(mask)
base = Image.alpha_composite(base, sym)

# 에메랄드 포인트: 글자 아래 짧은 라운드 액센트 바
bar_w, bar_h = int(S * 0.235), int(S * 0.020)
bx0, by0 = (S - bar_w) // 2, int(S * 0.705)
bar = Image.new("RGBA", (S, S), (0, 0, 0, 0))
ImageDraw.Draw(bar).rounded_rectangle([bx0, by0, bx0 + bar_w, by0 + bar_h], radius=bar_h // 2, fill=EMERALD + (255,))
halo = Image.new("RGBA", (S, S), EMERALD + (0,))
halo.paste(EMERALD + (120,), (0, 0, S, S), bar.split()[3].filter(ImageFilter.GaussianBlur(S * 0.020)))
base = Image.alpha_composite(base, halo)
base = Image.alpha_composite(base, bar)

# 미세한 비네트로 가장자리를 가라앉힘
vig = Image.new("L", (S, S), 0)
vd = ImageDraw.Draw(vig)
for i in range(40):
    t = i / 39
    inset = int(S * 0.5 * t)
    vd.ellipse([inset, inset, S - inset, S - inset], outline=int(70 * (1 - t)))
vig = vig.filter(ImageFilter.GaussianBlur(S * 0.06))
base = Image.alpha_composite(base, Image.merge("RGBA", (Image.new("L", (S, S), 0),) * 3 + (vig,)))

for name, px in (("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180)):
    base.convert("RGB").resize((px, px), Image.LANCZOS).save(os.path.join(OUT, name), optimize=True)
    print("wrote", name, px)
