#!/usr/bin/env python3
"""Render high-res UI preview images from the generated portal.

No headless browser is available on this machine (no chromium /
firefox / playwright), so these are GENERATED PREVIEWS, not browser
screenshots: card/collection text is parsed verbatim from
website/index.html and drawn in the portal red/black style with PIL.
Every image carries that label on its face. Re-run after a portal
rebuild:  python3 tools/render-ui-snapshots.py
Outputs: docs/snapshots/*.png + ~/workspace/kat-ui-snapshots-2026-12-13/
"""
import html as html_mod
import re
import shutil
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PORTAL = (ROOT / "website" / "index.html").read_text(encoding="utf-8")
OUT_REPO = ROOT / "docs" / "snapshots"
OUT_WS = ROOT.parent / "kat-ui-snapshots-2026-12-13"

BG = (5, 2, 3)
CARD = (20, 4, 6)
BORDER = (92, 17, 25)
RED = (225, 6, 24)
TEXT = (245, 240, 238)
MUTED = (190, 170, 168)
GOLD = (255, 204, 64)

F = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FB = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
font = lambda size, bold=False: ImageFont.truetype(FB if bold else F, size)


def text_of(fragment):
    txt = re.sub(r"<script.*?</script>", "", fragment, flags=re.S)
    txt = html_mod.unescape(re.sub(r"<[^>]+>", " ", txt))
    return re.sub(r"\s+", " ", txt).strip()


def wrap(draw, text, fnt, width):
    lines, cur = [], ""
    for word in text.split():
        trial = (cur + " " + word).strip()
        if draw.textlength(trial, font=fnt) <= width:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def header(draw, w, title, subtitle):
    draw.rectangle([0, 0, w, 14], fill=RED)
    draw.text((64, 48), "8IE8IE ENGINE · KAT FIVE GUARDIANS",
              font=font(30, True), fill=RED)
    draw.text((64, 96), title, font=font(72, True), fill=TEXT)
    y = 190
    for line in wrap(draw, subtitle, font(34), w - 128):
        draw.text((64, y), line, font=font(34), fill=MUTED)
        y += 46
    return y + 24


def footer(draw, w, h, note):
    draw.rectangle([0, h - 96, w, h], fill=(14, 3, 5))
    draw.text((64, h - 68),
              "GENERATED PREVIEW — not a browser screenshot "
              "(no headless browser on this machine).",
              font=font(30, True), fill=GOLD)
    draw.text((64, h - 34), note, font=font(26), fill=MUTED)


def card(draw, x, y, cw, ch, title, lines, accent=RED):
    draw.rounded_rectangle([x, y, x + cw, y + ch], radius=28,
                           fill=CARD, outline=BORDER, width=3)
    draw.rectangle([x, y, x + 10, y + ch], fill=accent)
    ty = y + 36
    for line in wrap(draw, title, font(40, True), cw - 72):
        draw.text((x + 40, ty), line, font=font(40, True), fill=TEXT)
        ty += 52
    ty += 8
    for line in lines:
        for sub in wrap(draw, line, font(32), cw - 72):
            draw.text((x + 40, ty), sub, font=font(32), fill=MUTED)
            ty += 44


def inventory_cards():
    cards = []
    for m in re.finditer(
            r'data-inv-chain="([^"]+)"><h4>([^<]+)</h4>'
            r"<p>([^<]+)</p><p>([^<]+)</p><p>([^<]+)</p>"
            r'<p id="inv-status-[^"]+"[^>]*>([^<]+)</p>', PORTAL):
        cards.append((m.group(1), m.group(2),
                      [m.group(3), m.group(4), m.group(5), m.group(6)]))
    assert len(cards) == 7, f"expected 7 inventory cards, got {len(cards)}"
    assert cards[-1][0] == "robinhood" and "EXPLORATION ONLY" in cards[-1][1]
    return cards


def render_inventory():
    w, h = 1920, 1580
    img = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(img)
    y = header(d, w, "Multi-Chain Inventory",
               "READ-ONLY · ZERO SIGNING in this view. Each chain queries "
               "in an isolated worker thread; no RPC configured, no keys, "
               "balances UNKNOWN until a verified source is connected.")
    cards = inventory_cards()
    cols, gap, margin = 3, 36, 64
    cw = (w - 2 * margin - (cols - 1) * gap) // cols
    ch = 380
    for i, (cid, title, lines) in enumerate(cards):
        x = margin + (i % cols) * (cw + gap)
        cy = y + (i // cols) * (ch + gap)
        accent = GOLD if cid == "robinhood" else RED
        card(d, x, cy, cw, ch, title, lines, accent)
    footer(d, w, h, "Source: website/index.html #inventory (7 chains) · "
                     "Robinhood Chain exploration-only, not deployed.")
    return img


def render_collections():
    w, h = 1920, 1240
    img = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(img)
    y = header(d, w, "Collections",
               "KAT Marketplace + Ordinals Markets — honest states only: "
               "NOT LISTED / UNKNOWN, never invented floors or volumes.")
    # Marketplace collectible cards, parsed from the portal panel.
    seg = PORTAL[PORTAL.find('id="panel-marketplace"'):]
    seg = seg[:seg.find('id="panel-', 10)]
    lions = re.findall(
        r"(FORGE|SENTINEL|PULSE|NEXUS|SOVEREIGN)\s+"
        r"(RIGHT ARM|LEFT ARM|TORSO|HIPS LEGS|HEAD) · ([A-Z ]+?)\s+"
        r"INSCRIPTION-READY NOT INSCRIBED FLOOR: NOT LISTED MODEL: PENDING",
        text_of(seg))
    assert len(lions) == 5, f"expected 5 lion collectibles, got {lions}"
    cols, gap, margin = 3, 36, 64
    cw = (w - 2 * margin - (cols - 1) * gap) // cols
    ch = 360
    items = [(name, [f"{part} · {role}", "INSCRIPTION-READY",
                     "NOT INSCRIBED", "FLOOR: NOT LISTED",
                     "MODEL: PENDING"]) for name, part, role in lions]
    # Ordinals collections honest-empty card, verbatim portal lines.
    ord_seg = PORTAL[PORTAL.find('id="panel-ordinals"'):]
    ord_txt = text_of(ord_seg[:ord_seg.find('id="panel-', 10)])
    assert "No collections exist to rank yet" in ord_txt
    assert "0 inscriptions in the regtest proof" in ord_txt
    items.append(("Ordinals Markets", [
        "0 inscriptions in the regtest proof 2026-12-12",
        "No collections exist to rank yet",
        "Floor and volume: UNKNOWN",
        "Live indexer status: UNKNOWN"]))
    for i, (title, lines) in enumerate(items):
        x = margin + (i % cols) * (cw + gap)
        cy = y + (i // cols) * (ch + gap)
        card(d, x, cy, cw, ch, title, lines,
             GOLD if title == "Ordinals Markets" else RED)
    footer(d, w, h, "Source: website/index.html #panel-marketplace + "
                     "#panel-ordinals · placeholder art, model pending.")
    return img


def main():
    OUT_REPO.mkdir(parents=True, exist_ok=True)
    OUT_WS.mkdir(parents=True, exist_ok=True)
    for name, img in [("inventory-7-chains.png", render_inventory()),
                      ("collections.png", render_collections())]:
        path = OUT_REPO / name
        img.save(path, optimize=True)
        shutil.copyfile(path, OUT_WS / name)
        print(f"{path} {img.size[0]}x{img.size[1]} "
              f"{path.stat().st_size} B -> {OUT_WS / name}")


if __name__ == "__main__":
    main()
