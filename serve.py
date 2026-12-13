"""Serve dist/ over HTTP for the test scripts (photos and textures need a real origin, not file://)."""
import threading, functools, pathlib, http.server, socketserver, sys

# How the tests open the browser: installed Chrome on this Mac's graphics card, so the 3D runs at real speed.
# Anywhere else, Playwright's own Chromium drawing in software (slow, and its frame rates mean nothing).
GPU = (dict(channel="chrome", args=["--use-angle=metal", "--ignore-gpu-blocklist"]) if sys.platform == "darwin" and pathlib.Path("/Applications/Google Chrome.app").exists()
       else dict(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]))

_url = None
def site_url():
    global _url
    if _url: return _url
    root = pathlib.Path(__file__).parent / "dist"
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    handler = functools.partial(Quiet, directory=str(root))
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    _url = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    return _url
