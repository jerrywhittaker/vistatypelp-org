#!/usr/bin/env python3
"""Serve public/ the way the live site actually serves it.

    python3 tools/preview.py        # then open http://localhost:8080

Python's own `python3 -m http.server` is close, but it gets two things wrong,
and both of them are things you would want to catch before publishing:

  * Cloudflare drops the .html from an address, so the live site answers
    /install. Plain http.server does not, so the "Installing" link in the
    navigation comes back not-found in a preview — the one link most worth
    checking.
  * Cloudflare shows our own 404.html for an address that does not exist.
    Plain http.server shows its own gray error page instead.

The live site also answers /latest-release.json, which tells the front page
which version is current. This does the same, by asking GitHub.

To see the page as it will look after a release that has not happened yet, make
one up. Nothing is sent anywhere, and only this preview is affected:

    python3 tools/preview.py --pretend 3.1 --port 8081

Stop it with Ctrl+C.
"""

import argparse
import json
import sys
import time
import urllib.request
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "public"
GITHUB = "https://api.github.com/repos/jerrywhittaker/vistatype-lp/releases/latest"
RELEASES = "https://github.com/jerrywhittaker/vistatype-lp/releases"
KEEP = 15 * 60  # seconds to keep GitHub's answer, the same as the live site


class LatestRelease:
    """What the front page is told about the newest release."""

    def __init__(self, pretend=None):
        self.pretend = pretend
        self.kept = None
        self.when = 0

    def answer(self):
        if self.pretend:
            return json.dumps(self.made_up()).encode()
        if self.kept is None or time.monotonic() - self.when > KEEP:
            ask = urllib.request.Request(
                GITHUB, headers={"User-Agent": "latest-release-lookup"})
            with urllib.request.urlopen(ask, timeout=3) as response:
                self.kept = response.read()
            self.when = time.monotonic()
        return self.kept

    def made_up(self):
        tag = "v" + self.pretend
        names = [
            f"VistaType.LP.and.Braille.Macros.Setup.{self.pretend}.exe",
            "VistaType-LP-Large-Print-Guide.pdf",
            "VistaType-LP-Braille-Guide.pdf",
        ]
        return {
            "tag_name": tag,
            "published_at": datetime.now(timezone.utc).isoformat(),
            "html_url": f"{RELEASES}/tag/{tag}",
            "assets": [
                {"name": n, "browser_download_url": f"{RELEASES}/download/{tag}/{n}"}
                for n in names
            ],
        }


class LikeCloudflare(SimpleHTTPRequestHandler):
    release = LatestRelease()

    def do_GET(self):
        if self.path.split("?")[0] != "/latest-release.json":
            return super().do_GET()
        try:
            status, body = 200, self.release.answer()
        except OSError as problem:
            print(f"  GitHub did not answer: {problem}", file=sys.stderr)
            status, body = 502, b"{}"
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def translate_path(self, path):
        local = Path(super().translate_path(path))
        # /install -> install.html, the way the live site answers it.
        if not local.exists() and not local.suffix:
            with_html = local.with_suffix(".html")
            if with_html.is_file():
                return str(with_html)
        return str(local)

    def send_error(self, code, message=None, explain=None):
        page = ROOT / "404.html"
        if code == 404 and page.is_file():
            body = page.read_bytes()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)
            return
        super().send_error(code, message, explain)

    def end_headers(self):
        # Never let a browser hold on to an old copy while you are working.
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("  %s\n" % (fmt % args))


def main():
    options = argparse.ArgumentParser(description="Preview the site.")
    options.add_argument("--port", type=int, default=8080)
    options.add_argument("--pretend", metavar="VERSION",
                         help="act as if this version had been released, with "
                              "its installer and both guides")
    chosen = options.parse_args()
    LikeCloudflare.release = LatestRelease(chosen.pretend)

    handler = partial(LikeCloudflare, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", chosen.port), handler) as httpd:
        print(f"Serving {ROOT} at http://localhost:{chosen.port}")
        print("Addresses work the same as the live site. Ctrl+C to stop.")
        httpd.serve_forever()


if __name__ == "__main__":
    main()
