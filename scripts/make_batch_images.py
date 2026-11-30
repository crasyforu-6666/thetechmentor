#!/usr/bin/env python3
"""Render share previews (1200x630) and Meta ad creatives (1080x1080) for each advertised live batch.

    python3 scripts/make_batch_images.py

Reads src/content/batches.json; writes public/batch-og/<slug>.png and public/ads/<slug>-1080.png.
"""
import json
import os
import sys
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "legacy", "scripts"))
from og_product_image import Image, ImageDraw, font, glow, wrap, LOGO_SVG  # noqa: E402

BATCHES = {"sap-mm": ("mm", "SAP MM", "Materials Management", 29999),
           "sap-basis": ("basis", "SAP BASIS", "System Administration", 34999),
           "sap-fico": ("fico", "SAP FICO", "Finance & Controlling", 34999),
           "sap-sd": ("sd", "SAP SD", "Sales & Distribution", 29999)}


def logo(size):
    import io
    import cairosvg
    return Image.open(io.BytesIO(cairosvg.svg2png(url=LOGO_SVG, output_width=size, output_height=size))).convert("RGBA")


def base(w, h):
    grad = Image.linear_gradient("L").resize((w, h))
    img = Image.composite(Image.new("RGBA", (w, h), (22, 10, 60, 255)), Image.new("RGBA", (w, h), (7, 6, 30, 255)), grad)
    glow(img, (int(w * .85), int(h * .12)), int(w * .28), (124, 58, 237, 160))
    glow(img, (int(w * .1), int(h * .95)), int(w * .24), (34, 211, 238, 80))
    glow(img, (int(w * .65), int(h * .85)), int(w * .2), (236, 72, 153, 70))
    return img


def brand_row(img, d, x, y, size):
    img.alpha_composite(logo(size), (x, y))
    f = font("bold", int(size * .6))
    xx = x + size + 14
    for part, col in (("the", (244, 242, 255)), ("Tech", (167, 139, 250)), ("Mentor", (244, 242, 255))):
        d.text((xx, y + size * .16), part, font=f, fill=col)
        xx += d.textlength(part, font=f)


def pill(d, x, y, text, f, fill, fg=(255, 255, 255)):
    w = d.textlength(text, font=f) + 40
    h = f.size + 24
    d.rounded_rectangle((x, y, x + w, y + h), radius=h // 2, fill=fill)
    d.text((x + 20, y + 11), text, font=f, fill=fg)
    return w


def render(slug, mod, start, time_, square):
    _, name, sub, price = BATCHES[slug]
    W, H = (1080, 1080) if square else (1200, 630)
    img = base(W, H)
    d = ImageDraw.Draw(img)
    pad = 72
    brand_row(img, d, pad, 60, 60 if square else 52)
    when = date.fromisoformat(start).strftime("%-d %b")
    if square:
        pill(d, pad, 190, f"LIVE BATCH · STARTS {when.upper()}", font("bold", 30), (16, 185, 129, 255))
        d.text((pad, 290), name, font=font("black", 150), fill=(255, 255, 255))
        d.text((pad, 470), sub, font=font("bold", 56), fill=(196, 187, 255))
        fs = font("semibold", 38)
        y = 600
        for line in (f"🗓  {time_}", "💻  Live online + recordings", "🖥  6-month S/4HANA practice server", "🎯  Max 8 seats · placement support"):
            for ln in wrap(d, line.split("  ", 1)[1], fs, W - 2 * pad - 20, 2):
                d.text((pad, y), "•  " + ln, font=fs, fill=(220, 217, 245))
                y += 52
        d.rounded_rectangle((pad, H - 170, W - pad, H - 72), radius=49, fill=(124, 58, 237, 255))
        cta = "Join the FREE demo class →"
        fc = font("black", 44)
        d.text(((W - d.textlength(cta, font=fc)) / 2, H - 148), cta, font=fc, fill=(255, 255, 255))
    else:
        pill(d, W - pad - 330, 60, f"STARTS {when.upper()}", font("bold", 26), (16, 185, 129, 255))
        d.text((pad, 165), "LIVE MENTORED BATCH · ONLINE", font=font("semibold", 24), fill=(167, 139, 250))
        d.text((pad, 205), name, font=font("black", 112), fill=(255, 255, 255))
        d.text((pad, 340), sub, font=font("bold", 44), fill=(196, 187, 255))
        d.rounded_rectangle((pad, 420, pad + 120, 426), radius=3, fill=(34, 211, 238))
        d.text((pad, 455), time_, font=font("semibold", 28), fill=(220, 217, 245))
        d.text((pad, H - 92), f"Free demo first · ₹{price:,} · EMI available", font=font("semibold", 26), fill=(205, 201, 234))
        fd = font("bold", 26)
        dom = "youronementor.com"
        d.text((W - pad - d.textlength(dom, font=fd), H - 92), dom, font=fd, fill=(167, 139, 250))
    return img.convert("RGB")


def main():
    data = json.load(open(os.path.join(ROOT, "src", "content", "batches.json")))
    by_id = {m["id"]: m for m in data["modules"]}
    for slug, (mid, *_rest) in BATCHES.items():
        m = by_id[mid]
        for square, out in ((False, f"public/batch-og/{slug}.png"), (True, f"public/ads/{slug}-1080.png")):
            path = os.path.join(ROOT, out)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            render(slug, m, m["startDate"], m["time"], square).save(path, "PNG", optimize=True)
            print("wrote", out)


if __name__ == "__main__":
    main()
