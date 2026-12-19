"""Deterministic transformations shared by the local and S3 event workers."""

import csv
import io
import json
import re

LIMIT = 1024 * 1024
MAX_OUTPUT = 3 * LIMIT


class InvalidFile(ValueError):
    pass


def validate(name, raw):
    if not isinstance(name, str) or not re.fullmatch(
        r"[\w ().-]{1,100}\.(txt|csv|json)", name, re.I
    ):
        raise InvalidFile(
            "Use a CSV, JSON or TXT filename with letters, numbers, spaces, dots, parentheses, underscores or hyphens."
        )
    if not 0 < len(raw) <= LIMIT:
        raise InvalidFile("Choose a nonempty file up to 1 MiB.")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeError:
        raise InvalidFile("Save the file as UTF-8 and try again.") from None
    if not text.strip() or re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", text):
        raise InvalidFile("Expected readable text. Check for empty or binary content.")
    return text


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise InvalidFile(
                "The JSON contains duplicate keys. Give each field a unique name."
            )
        result[key] = value
    return result


def invalid_number(_):
    raise InvalidFile("JSON numbers must be finite.")


def format_json(text):
    # Retain original number tokens, including integers beyond JS precision.
    class Number(str):
        pass

    try:
        value = json.loads(
            text,
            object_pairs_hook=unique_keys,
            parse_int=Number,
            parse_float=Number,
            parse_constant=invalid_number,
        )
    except json.JSONDecodeError as exc:
        raise InvalidFile(
            f"JSON line {exc.lineno}, column {exc.colno}. {exc.msg}."
        ) from None
    except RecursionError:
        raise InvalidFile("JSON nesting exceeds 40 levels.") from None

    def emit(node, depth=0):
        if depth > 40:
            raise InvalidFile("JSON nesting exceeds 40 levels.")
        if isinstance(node, Number):
            yield str(node)
        elif isinstance(node, (dict, list)):
            mapping = isinstance(node, dict)
            yield "{" if mapping else "["
            for i, (key, child) in enumerate(
                node.items() if mapping else enumerate(node)
            ):
                yield ("," if i else "") + "\n" + "  " * (depth + 1)
                if mapping:
                    yield json.dumps(key, ensure_ascii=False) + ": "
                yield from emit(child, depth + 1)
            if node:
                yield "\n" + "  " * depth
            yield "}" if mapping else "]"
        else:
            yield json.dumps(node, ensure_ascii=False)

    stream = io.StringIO()
    for part in emit(value):
        stream.write(part)
        if stream.tell() > MAX_OUTPUT:
            raise InvalidFile("Formatted JSON exceeds the 3 MiB output limit.")
    output = stream.getvalue() + "\n"
    return output, {
        "Top-level entries": len(value) if isinstance(value, (dict, list)) else 1,
        "Input lines": len(text.splitlines()),
        "Output lines": len(output.splitlines()),
    }


def clean_csv(text, deduplicate):
    delimiter = ","
    if "," not in text.splitlines()[0] and ";" in text.splitlines()[0]:
        delimiter = ";"
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, strict=True)
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    header, seen = None, set()
    kept = duplicates = empty = trimmed = 0
    try:
        for row in reader:
            fields = tuple(field.strip() for field in row)
            if not any(fields):
                empty += 1
                continue
            trimmed += sum(a != b for a, b in zip(row, fields))
            if header is None:
                header = fields
                if len(fields) > 256 or "" in fields or len(set(fields)) != len(fields):
                    raise InvalidFile(
                        "Use up to 256 distinct, nonempty CSV column names."
                    )
                writer.writerow(header)
                continue
            if len(fields) != len(header):
                raise InvalidFile(
                    f"CSV line {reader.line_num} has {len(fields)} fields. Expected {len(header)}."
                )
            if deduplicate:
                if fields in seen:
                    duplicates += 1
                    continue
                seen.add(fields)
            writer.writerow(fields)
            kept += 1
    except csv.Error:
        raise InvalidFile(
            f"Check CSV quotes or field length near line {reader.line_num}."
        ) from None
    if not header:
        raise InvalidFile("A CSV header is required.")
    return stream.getvalue(), {
        "Rows kept": kept,
        "Duplicates removed": duplicates,
        "Blank rows removed": empty,
        "Fields trimmed": trimmed,
        "Columns": len(header),
    }


def clean_text(text):
    lines = text.splitlines()
    cleaned = [line.rstrip() for line in lines]
    output = "\n".join(cleaned) + "\n"
    words = re.findall(r"\w+", output.casefold())
    return output, {
        "Lines": len(lines),
        "Words": len(words),
        "Unique words": len(set(words)),
        "Lines trimmed": sum(a != b for a, b in zip(lines, cleaned)),
    }


def process(name, raw, deduplicate=True):
    text = validate(name, raw)
    kind = name.rsplit(".", 1)[1].lower()
    if kind == "csv":
        output, stats = clean_csv(text, deduplicate)
    elif kind == "json":
        output, stats = format_json(text)
    else:
        output, stats = clean_text(text)
    try:
        encoded = output.encode("utf-8")
    except UnicodeError:
        raise InvalidFile("The JSON contains an invalid Unicode escape.") from None
    if len(encoded) > MAX_OUTPUT:
        raise InvalidFile("The result exceeds 3 MiB. Use a smaller input.")
    return encoded, {
        "stats": stats,
        "outputBytes": len(encoded),
        "before": text[:900],
        "after": output[:900],
        "truncated": max(len(text), len(output)) > 900,
    }
