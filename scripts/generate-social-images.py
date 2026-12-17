#!/usr/bin/env python3
"""Generate the Open Graph card and GitHub social preview from the real
selector screenshot (docs/screenshots/selector.png).

Outputs:
  public/og.png               1200x630  (og:image / Twitter card)
  .github/social-preview.png  1280x640  (upload manually in repo Settings)

Requires Pillow. Re-run after refreshing docs/screenshots/selector.png.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SCREENSHOT = ROOT / "docs" / "screenshots" / "selector.png"

BG = (10, 10, 10)
PANEL = (16, 16, 16)
BORDER = (38, 38, 38)
TEXT = (245, 245, 245)
MUTED = (163, 163, 163)
ACCENT = (23, 147, 209)

FONT_DIRS = [
    "/usr/share/fonts/liberation",
    "/usr/share/fonts/truetype/liberation",
    "/usr/share/fonts/truetype/dejavu",
]


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    for directory in FONT_DIRS:
        path = Path(directory) / name
        if path.exists():
            return ImageFont.truetype(str(path), size)
    return ImageFont.load_default(size=size)


def wrap(draw: ImageDraw.ImageDraw, text: str, fnt, max_width: int):
    lines, current = [], ""
    for word in text.split():
        trial = f"{current} {word}".strip()
        if draw.textlength(trial, font=fnt) <= max_width:
            current = trial
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def card(width: int, height: int) -> Image.Image:
    img = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(img)

    # Screenshot panel on the right, cropped from the real selector.
    shot = Image.open(SCREENSHOT).convert("RGB")
    panel_w = int(width * 0.52)
    panel_x = width - panel_w
    scale = max(panel_w / shot.width, height / shot.height)
    shot = shot.resize(
        (round(shot.width * scale), round(shot.height * scale)),
        Image.LANCZOS,
    )
    # Keep the header and first category visible: crop from the top-left.
    shot = shot.crop((0, 0, panel_w, height))
    img.paste(shot, (panel_x, 0))
    draw.line([(panel_x, 0), (panel_x, height)], fill=BORDER, width=2)

    margin = 56
    text_w = panel_x - margin * 2

    # Brand row.
    y = 64
    draw.rounded_rectangle([margin, y + 4, margin + 18, y + 22], 4, fill=ACCENT)
    brand_font = font("LiberationMono-Bold.ttf", 30)
    draw.text((margin + 32, y), "SimpleArch", font=brand_font, fill=TEXT)

    # Headline.
    y += 84
    headline_font = font("LiberationSans-Bold.ttf", 52)
    for line in wrap(
        draw, "Arch Linux post-install script generator", headline_font, text_w
    ):
        draw.text((margin, y), line, font=headline_font, fill=TEXT)
        y += 62

    # Subline.
    y += 14
    sub_font = font("LiberationSans-Regular.ttf", 27)
    for line in wrap(
        draw,
        "Pick every layer yourself. Get one generated setup script.",
        sub_font,
        text_w,
    ):
        draw.text((margin, y), line, font=sub_font, fill=MUTED)
        y += 38

    # Footer.
    url_font = font("LiberationMono-Regular.ttf", 26)
    draw.text((margin, height - 72), "simplearch.live", font=url_font, fill=ACCENT)

    return img


def main() -> None:
    og = card(1200, 630)
    og_path = ROOT / "public" / "og.png"
    og.save(og_path, optimize=True)
    print(f"wrote {og_path} {og.size}")

    social = card(1280, 640)
    social_path = ROOT / ".github" / "social-preview.png"
    social.save(social_path, optimize=True)
    print(f"wrote {social_path} {social.size}")


if __name__ == "__main__":
    main()
