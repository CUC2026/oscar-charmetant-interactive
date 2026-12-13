"""Turn the uploaded photos, logos and resume into the files the site serves.
Everything is re-encoded from pixels, so no camera metadata (GPS, device) survives."""
import pathlib
from PIL import Image, ImageOps, ImageFilter, ImageEnhance, ImageDraw

U = pathlib.Path('/mnt/user-data/uploads')
OUT = pathlib.Path(__file__).parent / 'assets'
BW, BH = 960, 640  # photo frames in the scene are 3:2

def load(name):
    return ImageOps.exif_transpose(Image.open(U / name)).convert('RGB')

def viewer(im, long=1800, wide=2400):
    w, h = im.size
    lim = wide if w / h > 2 else long
    k = min(1, lim / max(w, h))
    return im.resize((round(w * k), round(h * k)), Image.LANCZOS) if k < 1 else im

def crop32(im, cx=0.5, cy=0.5):
    w, h = im.size
    if w / h > 1.5: cw, ch = round(h * 1.5), h
    else: cw, ch = w, round(w / 1.5)
    x0 = min(max(0, round(cx * w - cw / 2)), w - cw); y0 = min(max(0, round(cy * h - ch / 2)), h - ch)
    return im.crop((x0, y0, x0 + cw, y0 + ch)).resize((BW, BH), Image.LANCZOS)

def fill32(im):
    # the whole picture, centred on a dark, blurred copy of itself
    bg = ImageOps.fit(im, (BW, BH), Image.LANCZOS).filter(ImageFilter.GaussianBlur(26))
    bg = ImageEnhance.Brightness(bg).enhance(0.42)
    w, h = im.size; k = BH / h
    fg = im.resize((round(w * k), BH), Image.LANCZOS)
    bg.paste(fg, ((BW - fg.width) // 2, 0))
    return bg

def save(im, path, q):
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, 'WEBP', quality=q, method=6)
    return path

# id, upload, how the scene frame shows it: ('crop', cx, cy) | ('fill',) | None (viewer only)
PHOTOS = [
    ('banette-1', '246bfedb-image.jpg', ('crop', 0.5, 0.0)),
    ('captain-1', 'c5dcab9f-image.jpg', ('fill',)),
    ('marathon-1', '6b964d5c-image.jpg', ('fill',)),
    ('marathon-2', '6ba59b68-image.jpg', ('crop', 0.5, 0.44)),
    ('wc-boston', 'f4ebe765-image.jpg', ('crop', 0.5, 0.5)),
    ('wc-tifo', 'aea360d1-image.jpg', ('crop', 0.5, 0.47)),
    ('wc-flag', '1d644e95-image.jpg', ('fill',)),
    ('wc-philadelphia', 'f57ba76b-image.jpg', ('fill',)),
    ('wc-warmup', '21fa34ca-image.jpg', ('crop', 0.5, 0.45)),
    ('wc-dallas', 'ba374e73-image.jpg', ('crop', 0.5, 0.48)),
    ('wc-stands', 'f42649e6-image.jpg', None),
    ('sel-skyline', 'c5ae7bad-image.jpg', ('crop', 0.55, 0.5)),
    ('sel-subway', 'fe9a1160-image.jpg', ('fill',)),
    ('sel-night-game', '1176e437-image.jpg', ('crop', 0.5, 0.5)),
    ('sel-escalators', '398d0996-image.jpg', ('crop', 0.5, 0.55)),
    ('sel-window', 'fd42889c-image.jpg', ('crop', 0.5, 0.55)),
    ('sel-dune', '55044d6f-image.jpg', ('crop', 0.5, 0.55)),
    ('sel-pan', '64b24971-image.jpg', ('crop', 0.5, 0.5)),
    ('sel-island', '0d0f92fa-image.jpg', ('crop', 0.5, 0.5)),
    ('sel-ski', '2a1eaf00-image.jpg', None),
    ('sel-clock', '76ef4675-image.jpg', None),
]
for pid, up, how in PHOTOS:
    im = load(up)
    v = viewer(im)
    save(v, OUT / 'photos' / f'{pid}.webp', 82)
    line = f'{pid}: {v.width}x{v.height}'
    if how:
        b = crop32(im, how[1], how[2]) if how[0] == 'crop' else fill32(im)
        save(b, OUT / 'photos' / f'{pid}-f.webp', 80); line += ' + frame'
    print(line)

# ---------- the resume, as a page image, with the phone number taken out ----------
im = Image.open(pathlib.Path('/home/claude/work/resume-1.png')).convert('RGB')
bg = im.getpixel((40, 300))
row = (385, 343, 1015, 402)
strip = im.crop(row)
d = ImageDraw.Draw(im); d.rectangle((90, row[1], row[2], row[3]), fill=bg)
im.paste(strip, (100, row[1]))
save(im, OUT / 'files' / 'resume-1.webp', 86)
im.crop((0, 0, im.width, 520)).save('/home/claude/work/resume_top_fixed.png')
print('resume', im.size, 'bg', bg)

# ---------- logos (used with the companies' permission) ----------
def bbox_of(im, test):
    px = im.load(); w, h = im.size; xs, ys = [], []
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            if test(px[x, y]): xs.append(x); ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)

ban = load('9f4d1c0e-image.png')
x0, y0, x1, y1 = bbox_of(ban, lambda p: sum(p) < 600)
pad = 70
canvas = Image.new('RGB', (x1 - x0 + 2 * pad, y1 - y0 + 2 * pad), (255, 255, 255))
canvas.paste(ban.crop((x0, y0, x1, y1)), (pad, pad)); ban = canvas
ban = ban.resize((1024, round(1024 * ban.height / ban.width)), Image.LANCZOS)
ban.save(OUT / 'logos' / 'banette.webp', quality=90, method=6); print('banette', ban.size)

col = load('fc1f1a6a-image.png')
x0, y0, x1, y1 = bbox_of(col, lambda p: p[0] > 200 and p[1] > 200 and p[2] > 200)
pad = 46
col = col.crop((x0 - pad, y0 - pad, x1 + pad, y1 + pad)).resize((768, round(768 * (y1 - y0 + 2 * pad) / (x1 - x0 + 2 * pad))), Image.LANCZOS)
col.save(OUT / 'logos' / 'coles.webp', quality=90, method=6); print('coles', col.size)

crest = load('8a88f294-image.png')
bgc = crest.getpixel((20, 20))
x0, y0, x1, y1 = bbox_of(crest, lambda p: abs(p[0] - bgc[0]) + abs(p[1] - bgc[1]) + abs(p[2] - bgc[2]) > 60)
crest = crest.crop((x0 - 4, y0 - 4, x1 + 5, y1 + 5)).convert('RGBA')
px = crest.load()
for y in range(crest.height):
    for x in range(crest.width):
        r, g, b, a = px[x, y]
        dist = abs(r - bgc[0]) + abs(g - bgc[1]) + abs(b - bgc[2])
        if dist < 40: px[x, y] = (r, g, b, 0)
        elif dist < 110: px[x, y] = (r, g, b, round(255 * (dist - 40) / 70))
crest = crest.resize((512, round(512 * crest.height / crest.width)), Image.LANCZOS)
crest.save(OUT / 'logos' / 'bcfc-crest.webp', quality=90, method=6); print('crest', crest.size, 'bg', bgc)
