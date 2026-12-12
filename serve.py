"""Serve dist/ over HTTP for the test scripts (photos and textures need a real origin, not file://)."""
import threading, functools, pathlib, http.server, socketserver

_url = None
def site_url():
    global _url
    if _url: return _url
    root = pathlib.Path(__file__).parent / "dist"
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(root))
    handler.log_message = lambda *a, **k: None
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    _url = f"http://127.0.0.1:{srv.server_address[1]}/index.html"
    return _url
