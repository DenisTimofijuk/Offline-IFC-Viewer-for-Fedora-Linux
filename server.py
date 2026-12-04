#!/usr/bin/env python3
"""Read-only static assets on loopback; never serves the project or IFC files."""
import argparse
import base64
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import mimetypes
import webbrowser

ROOT = Path(__file__).resolve().parent / 'dist'
IMPORT_MAP = b'{"imports":{"three":"./vendor/three.module.js"}}'
IMPORT_MAP_HASH = base64.b64encode(hashlib.sha256(IMPORT_MAP).digest()).decode()
CSP = ("default-src 'none'; script-src 'self' 'wasm-unsafe-eval' "
       f"'sha256-{IMPORT_MAP_HASH}'; style-src 'self'; connect-src 'self'; "
       "worker-src 'self'; img-src 'self' data:; base-uri 'none'; "
       "form-action 'none'; frame-ancestors 'none'")
# Only the constant inline import map is allowed; arbitrary inline JS is blocked.


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass  # No request, model, filename or error logs.

    def do_GET(self):
        if self.headers.get('Host') != f'127.0.0.1:{self.server.server_port}':
            self.send_error(403)
            return
        # Fixed allowlist, no directory browsing, queries, traversal or symlink escapes.
        name = self.path.removeprefix('/') or 'index.html'
        allowed = {'index.html', 'app.js', 'ifc-worker.js', 'units.js', 'style.css', 'icon.svg', 'LICENSE.txt', 'THIRD-PARTY-NOTICES.txt'}
        allowed.update('vendor/' + n for n in (
            'three.module.js', 'three.core.js', 'OrbitControls.js',
            'web-ifc-api.js', 'web-ifc.wasm', 'THREE-LICENSE.txt',
            'WEB-IFC-LICENSE.txt', 'manifest.json'))
        path = ROOT / name
        if name not in allowed or not path.is_file() or ROOT.resolve() not in path.resolve().parents:
            self.send_error(404)
            return
        self.send_response(200)
        content_type = {'.js': 'text/javascript', '.wasm': 'application/wasm'}.get(
            path.suffix, mimetypes.guess_type(name)[0] or 'application/octet-stream')
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(path.stat().st_size))
        self.send_header('Content-Security-Policy', CSP)
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        try:
            with path.open('rb') as source:
                while chunk := source.read(1024 * 1024):
                    self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    if not (ROOT / 'index.html').is_file():
        parser.exit(1, 'Missing offline assets. Run npm ci --ignore-scripts and npm run build first.\n')
    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
        url = f'http://127.0.0.1:{server.server_port}/'
        print(f'Offline IFC Viewer: {url}', flush=True)
        print('Close this terminal or press Ctrl+C to stop.', flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
