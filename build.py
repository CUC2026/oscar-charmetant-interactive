"""Build the site into dist/: the page, its script, fonts, landmark models, photos, and the files for search engines."""
import hashlib, pathlib, shutil, subprocess, sys

root = pathlib.Path(__file__).parent
dist = root / "dist"
dist.mkdir(exist_ok=True)
for old in dist.iterdir():  # start clean, so nothing from an earlier build is published
    shutil.rmtree(old) if old.is_dir() else old.unlink()
(dist / "assets").mkdir()


def asset(name, data):
    """Write a file whose name changes when its contents do, so browsers can keep it for good. Returns its path on the site."""
    stem, ext = name.rsplit(".", 1)
    path = f"assets/{stem}-{hashlib.sha256(data).hexdigest()[:10]}.{ext}"
    (dist / path).write_bytes(data)
    return path


js = subprocess.run([str(root / "node_modules/.bin/esbuild"), str(root / "src/app.js"), "--bundle", *([] if "--dev" in sys.argv else ["--minify"]),
                     "--format=iife", "--target=es2019", "--legal-comments=none"], check=True, stdout=subprocess.PIPE).stdout.decode()
for name in ("eiffel", "statue", "stadium"):
    js = js.replace(f"__{name.upper()}_GLB__", asset(f"{name}.glb", (root / "assets/models" / f"{name}.glb").read_bytes()))
app = asset("app.js", js.encode())

fonts = preload = ""
for file, weight in (("heros-regular.woff2", "400"), ("heros-bold.woff2", "500 700")):
    url = asset(file, (root / "fonts" / file).read_bytes())
    fonts += '@font-face{font-family:"Heros";src:url(%s) format("woff2");font-weight:%s;font-style:normal;font-display:swap}' % (url, weight)

page = (root / "src/page.html").read_text()
page = page.replace("<!--__PRELOAD__-->", f'<link rel="preload" href="{app}" as="script">').replace("<!--__APP__-->", f'<script defer src="{app}"></script>')
(dist / "index.html").write_text(page)

for sub in ("photos", "files", "logos"):
    if (root / "assets" / sub).exists():
        shutil.copytree(root / "assets" / sub, dist / sub)
for f in (root / "assets/web").iterdir():  # favicon, home-screen icon, link-preview image
    shutil.copy(f, dist / f.name)

import build_ai
build_ai.run(root, dist, fonts)  # About and 404 pages, AI block, robots.txt, llms.txt, sitemap
print(f"index.html {(dist / 'index.html').stat().st_size / 1024:.0f} KB, script {len(js) / 1024:.0f} KB")
