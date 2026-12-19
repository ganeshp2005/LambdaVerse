"""Start the local Python API and Vite together, reusing an existing demo."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from urllib.request import build_opener, ProxyHandler

ROOT = Path(__file__).resolve().parent
FRONTEND = ROOT / "frontend"
SITE = "http://localhost:5173"
API = "http://127.0.0.1:8787"
LOCAL = build_opener(ProxyHandler({}))


def ready(url):
    try:
        with LOCAL.open(url + "/health", timeout=2) as response:
            data = json.load(response)
            return data.get("mode") == "Demo" and "s3_handler" in data["templates"]
    except (OSError, ValueError, KeyError, AttributeError, TypeError):
        return False


def start(children, command, folder, endpoint):
    child = subprocess.Popen(command, cwd=folder, env={**os.environ, "VITE_AWS_API": "/local"})
    children.append(child)
    deadline = time.monotonic() + 45
    while child.poll() is None and time.monotonic() < deadline:
        if ready(endpoint):
            return
        time.sleep(0.25)
    raise SystemExit(f"Could not start {endpoint}. Check the process output and local ports.")


def main():
    children = []
    try:
        if not ready(SITE + "/local"):
            node = shutil.which("node")
            vite = FRONTEND / "node_modules/vite/bin/vite.js"
            if not node or not vite.is_file():
                raise SystemExit("Install Node.js and run npm ci in frontend first.")
            if not ready(API):
                start(children, [sys.executable, "-m", "backend.handler"], ROOT, API)
            start(children, [node, str(vite), "--port", "5173", "--strictPort"], FRONTEND, SITE+"/local")
        print(f"LambdaVerse Demo Mode is ready. Open {SITE}/#lab", flush=True)
        if children:
            print("Keep this window open. Press Ctrl+C to stop the processes started here.", flush=True)
            while all(child.poll() is None for child in children):
                time.sleep(1)
            raise SystemExit("A local service exited. Check the process output above.")
    except KeyboardInterrupt:
        pass
    finally:
        for child in reversed(children):
            if child.poll() is None:
                child.terminate()
                child.wait()


if __name__ == "__main__":
    main()
