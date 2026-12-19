"""Interpret small JSON-producing expressions without running submitted Python."""
import ast
import json
from .validators import check, templates


def expression(template, code):
    check(isinstance(code, str) and len(code.encode()) <= 4096, "Limit demo code to 4 KiB")
    try:
        tree = ast.parse(code)
    except (SyntaxError, RecursionError) as exc:
        raise ValueError(f"Check Python syntax on line {getattr(exc, 'lineno', 1)}") from None
    original = ast.parse(templates[template])
    check(len(tree.body) == 1 and isinstance(tree.body[0], ast.FunctionDef)
          and tree.body[0].body and isinstance(tree.body[0].body[-1], ast.Return),
          "Keep the handle(event) function and return a JSON value")
    value = tree.body[0].body[-1].value
    tree.body[0].body[-1] = original.body[0].body[-1]
    check(ast.dump(tree) == ast.dump(original), "Only edit the return expression in Demo Mode")
    check(value is not None and len(list(ast.walk(value))) <= 100, "Use a short return expression")
    return value


def evaluate(node, event, files, validating=False):
    def read(child):
        return evaluate(child, event, files, validating)

    if isinstance(node, ast.Constant) and type(node.value) in (str, int, bool, type(None), float):
        return node.value
    if isinstance(node, ast.Name) and node.id in ("event", "files"):
        return event if node.id == "event" else files
    if isinstance(node, ast.Dict):
        check(all(isinstance(k, ast.Constant) and isinstance(k.value, str) for k in node.keys),
              "Use string keys in response objects")
        return {key.value: read(val) for key, val in zip(node.keys, node.values)}
    if isinstance(node, ast.List):
        return [read(v) for v in node.elts]
    if isinstance(node, ast.Call) and not node.keywords:
        fn = ast.unparse(node.func)
        if fn == "event.get" and 1 <= len(node.args) <= 2:
            return event.get(*[read(arg) for arg in node.args])
        if fn == "str" and len(node.args) == 1:
            return str(read(node.args[0]))
        if ast.unparse(node) == "sum((item['size'] for item in files))":
            return sum(item["size"] for item in files)
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
        a, b = read(node.left), read(node.right)
        return 0 if validating else a + b
    if isinstance(node, ast.Compare) and len(node.ops) == 1 and isinstance(node.ops[0], ast.Eq):
        return read(node.left) == read(node.comparators[0])
    raise ValueError("Use JSON literals, event, event.get(), str(), + or == in the return expression")


def validate(template, code):
    try:
        json.dumps(evaluate(expression(template, code), {}, [], True), allow_nan=False)
    except (TypeError, OverflowError):
        raise ValueError("Invalid demo return expression") from None


def run(template, code, event):
    files = [r["s3"]["object"] for r in event.get("Records", [])] if template == "s3_handler" else []
    output = evaluate(expression(template, code), event, files)
    check(len(json.dumps(output, allow_nan=False)) <= 32768, "Response exceeds 32 KiB")
    return output
