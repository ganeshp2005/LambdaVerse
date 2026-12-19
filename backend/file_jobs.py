"""File job state machine. Storage and event delivery are supplied by the host."""

import base64
import binascii
import json
import re
import time
import uuid

from .file_engine import InvalidFile, process, validate

ID = re.compile(r"[0-9]{13}-[0-9a-f]{32}")
MAX_REQUEST = 1_410_000


def now():
    return time.time_ns() // 1_000_000


def read(store, key):
    return json.loads(store.get("jobs/" + key))


def write(store, record):
    store.put("jobs/" + record["id"], json.dumps(record).encode())


def summary(record):
    return {k: v for k, v in record.items() if k not in ("before", "after")}


def submit(store, data):
    name = data.get("name")
    dedup = data.get("deduplicate", True)
    if type(dedup) is not bool or not isinstance(data.get("data"), str):
        raise InvalidFile("Expected file content and a boolean deduplication option.")
    try:
        raw = base64.b64decode(data["data"], validate=True)
    except (binascii.Error, ValueError):
        raise InvalidFile("Could not read the upload.") from None
    validate(name, raw)
    stamp = now()
    # Reverse timestamp keeps the most recent jobs first on an S3 prefix listing.
    key = f"{9_999_999_999_999-stamp:013d}-{uuid.uuid4().hex}"
    record = dict(
        id=key,
        name=name,
        created=stamp,
        inputBytes=len(raw),
        state="queued",
        deduplicate=dedup,
    )
    write(store, record)
    try:
        store.put("incoming/" + key, raw)
        store.notify(key)
    except Exception:
        record.update(
            state="failed",
            error="Could not queue this file. Upload it again.",
            finished=now(),
        )
        write(store, record)
        raise
    return record


def process_job(store, key):
    if not ID.fullmatch(key):
        return
    try:
        record = read(store, key)
    except FileNotFoundError:
        return
    if record["state"] not in ("queued", "processing"):
        return
    record.update(state="processing", started=now())
    write(store, record)
    start = time.perf_counter()
    try:
        output, report = process(
            record["name"], store.get("incoming/" + key), record["deduplicate"]
        )
        store.put("output/" + key, output)
        record.update(report, state="complete")
    except InvalidFile as exc:
        record.update(state="failed", error=str(exc))
    except FileNotFoundError:
        record.update(
            state="failed", error="The original file has expired. Upload it again."
        )
    except Exception:
        record.update(
            state="failed", error="Processing failed. Check storage and try again."
        )
    record.update(
        finished=now(), durationMs=round((time.perf_counter() - start) * 1000, 3)
    )
    write(store, record)


def dispatch(store, method, path, body=b""):
    try:
        if path == "/health" and method == "GET":
            return 200, {"mode": store.mode}
        if path == "/jobs" and method == "GET":
            jobs = []
            for key in store.ids():
                if not ID.fullmatch(key):
                    continue
                try:
                    jobs.append(summary(read(store, key)))
                except FileNotFoundError:
                    continue
            return 200, jobs
        data = {}
        if method in ("POST", "DELETE"):
            if len(body) > MAX_REQUEST:
                return 413, {"error": "Upload a file no larger than 1 MiB."}
            data = json.loads(body)
            if not isinstance(data, dict):
                raise InvalidFile("Expected a JSON object.")
        if path == "/jobs" and method == "POST":
            return 202, submit(store, data)
        parts = path.strip("/").split("/")
        if len(parts) in (2, 3) and parts[0] == "jobs" and ID.fullmatch(parts[1]):
            key = parts[1]
            record = read(store, key)
            if method == "GET" and len(parts) == 2:
                return 200, record
            if method == "GET" and parts[2:] == ["file"]:
                if record["state"] != "complete":
                    return 409, {"error": "This file has no completed output."}
                return 200, store.get("output/" + key)
            if method == "DELETE" and len(parts) == 2:
                if data.get("confirm") != key:
                    return 400, {"error": "Confirm the job ID to delete."}
                if (
                    record["state"] in ("queued", "processing")
                    and now() - record["created"] < 900_000
                ):
                    return 409, {"error": "This file is still processing."}
                for prefix in ("incoming/", "output/", "jobs/"):
                    store.remove(prefix + key)
                return 200, {"deleted": key}
        return 404, {"error": "Unknown request."}
    except FileNotFoundError:
        return 404, {"error": "File unavailable or expired."}
    except InvalidFile as exc:
        return 400, {"error": str(exc)}
    except (ValueError, RecursionError):
        return 400, {"error": "Invalid request data."}
    except Exception:
        return 503, {
            "error": "File storage unavailable. Check the server and try again."
        }
