import json, time, urllib.parse, http.server
from .validators import check, name, config, file_data, templates
from .demo_service import Demo
from .authentication import authorized
from .event_manager import minutes
from .demo_editor import validate


def settings(service, data):
    cfg = config(data)
    if "code" in data:
        check(isinstance(service, Demo), "AWS accepts approved templates only")
        validate(cfg["template"], data["code"])
        cfg["code"] = data["code"]
    return cfg


def route(service, method, path, d, q):
    check(isinstance(d, dict))
    p = path.strip("/").split("/")
    if path == "/health" and method == "GET":
        return dict(
            mode="Demo" if isinstance(service, Demo) else "AWS", templates=templates
        )
    db = service.db
    if path == "/functions":
        if method == "GET":
            return list(db.values())
        check(method == "POST")
        c = settings(service, d)
        n = c["name"]
        check(n not in db and len(db) < 5, "Use a unique name. Maximum five functions.")
        db[n] = dict(c, status="Draft", triggers={})
        service.save()
        return db[n]
    n = name(p[1] if p[0] == "functions" and len(p) > 1 else q.get("id", d.get("id")))
    check(n in db, "Function not found")
    c = db[n]
    if p == ["functions", n]:
        if method == "GET":
            service.refresh(n)
            return c
        check(c["status"] != "Pending", "Refresh pending deployment first")
        if method == "PUT":
            check(d.get("name") == n)
            draft = settings(service, d)
            c.pop("code", None)
            c.update(draft)
            c["status"] = "Draft"
        elif method == "DELETE":
            check(d.get("confirm") == n, "Confirm deletion by name")
            service.delete(n)
            del db[n]
        else:
            raise ValueError("Unknown action")
        service.save()
        return c
    if p == ["functions", n, "deploy"] and method == "POST":
        check(c["status"] != "Pending")
        c.update(service.deploy(n, config(c)))
        if c["status"] == "Active":
            c["live"] = settings(service, c)
        service.save()
        return c
    if path in ("/metrics", "/logs") and method == "GET":
        h = int(q.get("hours", 1))
        check(h in (1, 6, 24))
        return getattr(service, p[0])(n, h)
    check(c["status"] == "Active" or (c["status"] == "Draft" and c.get("live")), "Deploy the function first")
    if p == ["functions", n, "invoke"] and method == "POST":
        source = d.get("source", "manual")
        event = d.get("input", {})
        check(
            source == "manual"
            or source == "api"
            and c["triggers"].get("api", {}).get("enabled"),
            "Enable API Gateway first",
        )
        check(
            isinstance(event, dict) and len(json.dumps(event)) <= 8192,
            "Provide a JSON object up to 8 KiB",
        )
        return service.invoke(n, source, event)
    if path == "/upload" and method == "POST":
        check(c["triggers"].get("s3", {}).get("enabled"), "Enable S3 first")
        return service.upload(n, d.get("file"), file_data(d))
    if p[:3] == ["functions", n, "triggers"] or path == "/schedules":
        if method == "GET":
            return c["triggers"]
        deleting = method == "DELETE" and len(p) == 4
        check(deleting or method == "POST")
        t = p[3] if deleting else "schedule" if path == "/schedules" else d.get("type")
        check(t in ("api", "s3", "schedule"))
        v = dict(enabled=False if deleting else d.get("enabled"))
        check(type(v["enabled"]) == bool)
        if t == "schedule":
            v["rate"] = d.get("rate", "rate(5 minutes)")
            minutes(v["rate"])
        if deleting:
            check(d.get("confirm") == t)
            service.unset(n, t) if hasattr(service, "unset") else None
            c["triggers"].pop(t, None)
        else:
            service.trigger(n, t, v)
            c["triggers"][t] = v
        service.save()
        return c
    raise ValueError("Unknown route")


def respond(factory, m, path, body, q):
    try:
        check(len(body) <= 1500000, "Payload too large")
        return 200, route(factory(), m, path, json.loads(body or "{}"), q or {})
    except (ValueError, TypeError, KeyError) as e:
        return 400, {
            "error": str(e)[:180] if type(e) == ValueError else "Invalid input"
        }
    except Exception as e:
        return 502, {
            "error": getattr(e, "response", {})
            .get("Error", {})
            .get("Code", "Service unavailable")
        }


def handler(event, context):
    from .function_manager import AWS

    if not authorized(event):
        return {"statusCode": 403, "body": '{"error":"Unauthorized"}'}
    status, data = respond(
        AWS,
        event["requestContext"]["http"]["method"],
        event["rawPath"],
        event.get("body") or "",
        event.get("queryStringParameters"),
    )
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json"},
        "body": json.dumps(data),
    }


if __name__ == "__main__":
    demo = Demo()

    class Local(http.server.BaseHTTPRequestHandler):
        def run_request(self):
            url = urllib.parse.urlsplit(self.path)
            size = int(self.headers.get("Content-Length", 0))
            if not 0 <= size <= 1500000 or (
                self.command != "GET"
                and self.headers.get_content_type() != "application/json"
            ):
                return self.send_error(400)
            status, data = respond(
                lambda: demo,
                self.command,
                url.path,
                self.rfile.read(size),
                dict(urllib.parse.parse_qsl(url.query)),
            )
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps(data).encode())

        do_GET = do_POST = do_PUT = do_DELETE = run_request

        def log_message(self, *args):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 8787), Local)
    server.timeout = 0.5
    while True:
        server.handle_request()
        demo.tick()
