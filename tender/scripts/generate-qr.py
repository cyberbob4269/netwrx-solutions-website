#!/usr/bin/env python3
"""Generate QR codes for the tender workshop page (no third-party services)."""

from pathlib import Path

URL = "https://www.netwrxsolutions.com/tender/"
OUT_DIR = Path(__file__).resolve().parent.parent / "qr"


def main():
    try:
        import qrcode
        from qrcode.image.svg import SvgPathImage
    except ImportError:
        raise SystemExit("Install first: pip install 'qrcode[pil]'")

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # PNG (print-friendly, at least 1200px)
    img = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=24, border=4)
    img.add_data(URL)
    img.make(fit=True)
    png = img.make_image(fill_color="black", back_color="white").convert("RGB")
    min_px = 1200
    w, h = png.size
    if w < min_px or h < min_px:
        from PIL import Image

        scale = max(min_px / w, min_px / h)
        png = png.resize((int(w * scale), int(h * scale)), Image.Resampling.NEAREST)
    png_path = OUT_DIR / "tender-page.png"
    png.save(png_path, dpi=(300, 300))
    w, h = png.size
    assert w >= 1200 and h >= 1200, f"PNG must be at least 1200px, got {w}x{h}"

    # SVG
    svg_path = OUT_DIR / "tender-page.svg"
    svg_qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=2)
    svg_qr.add_data(URL)
    svg_qr.make(fit=True)
    svg_qr.make_image(image_factory=SvgPathImage).save(svg_path)

    print(f"Wrote {png_path}")
    print(f"Wrote {svg_path}")
    print(f"URL: {URL}")


if __name__ == "__main__":
    main()