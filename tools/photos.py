#!/usr/bin/env python3
"""Превращает ваши фото в нужные сайту файлы: images/<имя>-480.webp и images/<имя>-800.webp.

Использование (нужен Pillow: pip install pillow):
    python tools/photos.py путь/к/папке_с_фото

Имя файла = имя картинки на сайте (расширение любое: jpg, png, heic не поддерживается):
    obj-1.jpg      -> основное фото объекта 1 (то, что в карточке первым)
    obj-1-g1.jpg   -> 2-е фото объекта 1
    obj-1-g2.jpg   -> 3-е фото,  obj-1-g3.jpg -> 4-е фото
Номера объектов — в js/data.js (поле image: 'obj-N'). Фото обрезаются до пропорций 10:7 по центру.
"""
import sys
from pathlib import Path
from PIL import Image, ImageOps

OUT = Path(__file__).resolve().parent.parent / "images"
RATIO = 10 / 7

def main(src: Path) -> None:
    files = [f for f in sorted(src.iterdir()) if f.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}]
    if not files:
        sys.exit("В папке нет jpg/png/webp")
    for f in files:
        im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
        w, h = im.size
        if w / h > RATIO:   # слишком широкое — режем по бокам
            nw = int(h * RATIO); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
        else:               # слишком высокое — режем сверху и снизу
            nh = int(w / RATIO); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
        for width in (800, 480):
            im.resize((width, round(width / RATIO)), Image.LANCZOS).save(OUT / f"{f.stem}-{width}.webp", quality=82)
        print("ok", f.stem)

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]))
