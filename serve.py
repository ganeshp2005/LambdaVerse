"""Production HTTP server for hosting LambdaVerse Files on a container platform."""

import json
import mimetypes
import os
import signal
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from backend.file_jobs import MAX_REQUEST, dispatch
from run_project import DIST, LocalFiles


class HostedFilesHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        print(f"{self.address_string()} - {format % args}", flush=True)

    def send(self, status, content, kind="application/json", head_only=False):
        if not isinstance(content, bytes):
            content = json.dumps(content).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
        )
        self.end_headers()
        if not head_only:
            self.wfile.write(content)

    def _same_origin(self):
        origin = self.headers.get("Origin")
        if not origin:
            return True
        host = self.headers.get("Host", "")
        parsed = urlsplit(origin)
        return parsed.scheme in ("http", "https") and parsed.netloc == host

    def handle_file_request(self):
        head_only = self.command == "HEAD"
        method = "GET" if head_only else self.command
        if not self._same_origin():
            return self.send(
                403,
                {"error": "Cross-origin requests are not allowed."},
                head_only=head_only,
            )
        path = urlsplit(self.path).path
        if path.startswith("/api/"):
            body = b""
            if method != "GET":
                try:
                    length = int(self.headers.get("Content-Length", "0"))
                except ValueError:
                    length = -1
                if (
                    not 0 <= length <= MAX_REQUEST
                    or self.headers.get_content_type() != "application/json"
                ):
                    return self.send(
                        400,
                        {"error": "Use JSON and files up to 1 MiB."},
                        head_only=head_only,
                    )
                body = self.rfile.read(length)
            status, value = dispatch(self.server.store, method, path[4:], body)
            return self.send(
                status,
                value,
                (
                    "application/octet-stream"
                    if isinstance(value, bytes)
                    else "application/json"
                ),
                head_only=head_only,
            )
        if method != "GET":
            return self.send(404, {"error": "Page unavailable."}, head_only=head_only)
        rel = "files.html" if path == "/" else path.lstrip("/")
        asset = (DIST / rel).resolve()
        if not asset.is_relative_to(DIST.resolve()) or not asset.is_file():
            return self.send(404, {"error": "Page unavailable."}, head_only=head_only)
        kind = (
            "text/javascript"
            if asset.suffix == ".js"
            else mimetypes.guess_type(asset.name)[0]
        )
        self.send(
            200,
            asset.read_bytes(),
            kind or "application/octet-stream",
            head_only=head_only,
        )

    do_GET = do_HEAD = do_POST = do_DELETE = handle_file_request


def main():
    port = int(os.environ.get("PORT", "8000"))
    data_dir = Path(os.environ.get("DATA_DIR", "/app/data")).resolve()
    if not (DIST / "files.html").exists():
        raise SystemExit("Compiled frontend missing at frontend/dist-files/files.html.")

    def _handle_sigterm(signum, frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, _handle_sigterm)

    with ThreadingHTTPServer(("0.0.0.0", port), HostedFilesHandler) as server:
        server.store = LocalFiles(data_dir)
        print(
            f"LambdaVerse Files listening on 0.0.0.0:{server.server_port} (data: {server.store.folder})",
            flush=True,
        )
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.store.close()


if __name__ == "__main__":
    main()
