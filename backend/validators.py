import re, json, base64, pathlib

templates = {
    p.stem: p.read_text()
    for p in (pathlib.Path(__file__).resolve().parents[1] / "lambda_functions").glob(
        "*py"
    )
    if p.stem in ("hello_world", "scheduled_handler", "api_handler", "s3_handler")
}


def check(ok, msg="Invalid request"):
    if not ok:
        raise ValueError(msg)


def name(n):
    check(
        isinstance(n, str) and re.fullmatch("[a-zA-Z][a-zA-Z0-9_-]{0,31}", n),
        "Use 1–32 letters, digits, underscores or hyphens starting with a letter",
    )
    return n


def config(d):
    c = {
        k: d.get(k)
        for k in "name description runtime handler memory timeout architecture template".split()
    }
    name(c["name"])
    check(
        isinstance(c["description"], str) and len(c["description"].encode()) <= 256,
        "Description exceeds 256 bytes",
    )
    check(
        c["runtime"] in ("python3.12", "python3.13")
        and c["architecture"] in ("arm64", "x86_64")
    )
    check(
        c["handler"] in ("index.handler", "index.main")
        and str(c["template"]) in templates
    )
    for k, a, b in [("memory", 128, 1024), ("timeout", 1, 30)]:
        check(type(c[k]) is int and a <= c[k] <= b)
    return c


def file_data(d):
    f = d.get("file", "")
    check(
        isinstance(f, str) and re.fullmatch(r"[\w-]{1,80}\.(txt|csv|json)", f),
        "Choose a .txt, .csv or .json file with a simple name",
    )
    raw = base64.b64decode(d.get("data", ""), validate=True)
    check(0 < len(raw) <= 1048576, "Upload 1 byte to 1 MiB")
    check("\0" not in raw.decode())
    if f.endswith(".json"):
        json.loads(raw)
    return raw
