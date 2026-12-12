import base64, pathlib, subprocess, sys

root = pathlib.Path(__file__).parent
dist = root / "dist"
dist.mkdir(exist_ok=True)

subprocess.run([str(root / "node_modules/.bin/esbuild"), str(root / "src/app.js"), "--bundle", *([] if "--dev" in sys.argv else ["--minify"]),
                "--format=iife", "--target=es2019", "--legal-comments=none", f"--outfile={dist / 'app.js'}"],
               check=True)
js = (dist / "app.js").read_text()
js = js.replace("</script", "<\\/script")
# the landmark models go inside the page (the artifact host serves no .glb files)
import base64 as _b64
_models = pathlib.Path(__file__).parent / "assets" / "models"
for _name in ("eiffel", "statue", "stadium"):
    js = js.replace(f"__{_name.upper()}_GLB__", "data:model/gltf-binary;base64," + _b64.b64encode((_models / f"{_name}.glb").read_bytes()).decode())

def face(file, weight):
    b64 = base64.b64encode((root / "fonts" / file).read_bytes()).decode()
    return ('@font-face{font-family:"Heros";src:url(data:font/woff2;base64,%s) format("woff2");'
            'font-weight:%s;font-style:normal;font-display:swap}' % (b64, weight))

fonts = face("heros-regular.woff2", "400") + face("heros-bold.woff2", "500 700")
page = (root / "src/page.html").read_text()
page = page.replace("/*__FONTS__*/", fonts).replace("<!--__APP__-->", "<script>" + js + "</script>")
out = dist / "index.html"
out.write_text(page)
import shutil
for sub in ("photos", "files", "logos"):  # the artifact's own files, loaded by relative path
    src = root / "assets" / sub
    if src.exists():
        shutil.rmtree(dist / sub, ignore_errors=True); shutil.copytree(src, dist / sub)
import build_ai
build_ai.run(root, dist, fonts)  # About page, AI block, robots.txt, llms.txt, sitemap
print(f"index.html {out.stat().st_size/1024:.0f} KB (js {len(js)/1024:.0f} KB)")
