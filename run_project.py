"""Run the real single-user file processor on loopback."""

import argparse
import json
import mimetypes
import os
import shutil
import subprocess
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from backend.file_jobs import ID, MAX_REQUEST, dispatch, process_job, read

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
DIST = FRONTEND / "dist-files"
DATA = (
    Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local" / "share"))
    / "LambdaVerse"
    / "files"
)


class LocalFiles:
    mode = "Local"

    def __init__(self, folder):
        self.folder = folder
        self.pool = ThreadPoolExecutor(max_workers=1)
        for namespace in ("jobs", "incoming", "output"):
            (folder / namespace).mkdir(mode=0o700, parents=True, exist_ok=True)
        for key in self.ids():
            if read(self, key)["state"] in ("queued", "processing"):
                self.notify(key)

    def ids(self):
        return sorted(
            p.name for p in (self.folder / "jobs").iterdir() if ID.fullmatch(p.name)
        )

    def get(self, key):
        return (self.folder / key).read_bytes()

    def put(self, key, content):
        path = self.folder / key
        temporary = path.with_suffix("." + uuid.uuid4().hex + ".tmp")
        try:
            with temporary.open("xb") as stream:
                stream.write(content)
                stream.flush()
                os.fsync(stream.fileno())
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)

    def remove(self, key):
        (self.folder / key).unlink(missing_ok=True)

    def notify(self, key):
        self.pool.submit(process_job, self, key)

    def close(self):
        self.pool.shutdown(wait=True)


class FilesHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, status, content, kind="application/json"):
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
        self.wfile.write(content)

    def handle_file_request(self):
        host = self.headers.get("Host", "")
        port = self.server.server_port
        if (
            host not in (f"localhost:{port}", f"127.0.0.1:{port}")
            or self.headers.get("Origin", "http://" + host) != "http://" + host
        ):
            return self.send(403, {"error": "Only the local app can use this server."})
        path = urlsplit(self.path).path
        if path.startswith("/api/"):
            body = b""
            if self.command != "GET":
                try:
                    length = int(self.headers.get("Content-Length", "0"))
                except ValueError:
                    length = -1
                if (
                    not 0 <= length <= MAX_REQUEST
                    or self.headers.get_content_type() != "application/json"
                ):
                    return self.send(400, {"error": "Use JSON and files up to 1 MiB."})
                body = self.rfile.read(length)
            status, value = dispatch(self.server.store, self.command, path[4:], body)
            return self.send(
                status,
                value,
                (
                    "application/octet-stream"
                    if isinstance(value, bytes)
                    else "application/json"
                ),
            )
        asset = (DIST / ("files.html" if path == "/" else path.lstrip("/"))).resolve()
        if (
            self.command != "GET"
            or not asset.is_relative_to(DIST.resolve())
            or not asset.is_file()
        ):
            return self.send(404, {"error": "Page unavailable."})
        kind = (
            "text/javascript"
            if asset.suffix == ".js"
            else mimetypes.guess_type(asset.name)[0]
        )
        self.send(200, asset.read_bytes(), kind or "application/octet-stream")

    do_GET = do_POST = do_DELETE = handle_file_request


def build():
    node = shutil.which("node")
    vite = FRONTEND / "node_modules/vite/bin/vite.js"
    if not node or not vite.exists():
        raise SystemExit("Install Node and run npm ci in frontend first.")
    subprocess.run(
        [node, str(vite), "build", "--config", "vite.files.config.js"],
        cwd=FRONTEND,
        check=True,
        env={**os.environ, "VITE_FILES_API": "/api"},
    )


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--port", type=int, default=8000)
    args.add_argument("--data", type=Path, default=DATA)
    args.add_argument("--build", action="store_true")
    opts = args.parse_args()
    if opts.build or not (DIST / "files.html").exists():
        build()
    with ThreadingHTTPServer(("127.0.0.1", opts.port), FilesHandler) as server:
        server.store = LocalFiles(opts.data.resolve())
        print(
            f"LambdaVerse Files is ready at http://127.0.0.1:{server.server_port}/",
            flush=True,
        )
        print("Private file directory", server.store.folder, flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.store.close()


if __name__ == "__main__":
    main()
