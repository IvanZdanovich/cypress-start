"""Check source files against the basic rules in basics.json, which sits next to this script.

Usage: python3 -I check_basics.py PATH [PATH ...]   (files or directories)
Prints each broken rule once: its lines, why the rule exists, what goes wrong, what to do, and an example.
Exit 1 when anything is found, 2 when no file matched a rule. It only reads files and prints.
Accept one finding with a comment on its line or the line above: `basics-ok: TAG - <the reason>`.
A comment without a reason does not count.

It matches text and bracket or indent blocks, not types, so a finding is a line to review. It cannot
see through a call into another function or file, and a clean run is not proof.

This script is the same file in every skill that ships it; only basics.json differs. Fields of a rule:
  tag, title             the name of the rule, and the rule in one sentence
  why, result, cost      the reason for it, what breaking it leads to, and what following it costs
  fix                    what to do instead
  files                  file name patterns, such as "*.dart"
  path                   regex the relative path must match
  tests                  "only" runs the rule on test files alone; without it test files are skipped
  find                   regex that marks a finding
  line_lacks             regex that clears the finding when it matches the same line
  inside                 regex that opens a block; the finding must sit in such a block
  block                  "tag" makes the finding's block one opening HTML or JSX tag; another value is an
                         element name, and the block runs to its closing tag
  block_has, block_lacks regexes for the block the finding opens
  file_has, file_lacks   regexes for the whole file
  bad, good, example     code that must and must not be found, and the path it is tested under
`{name}` in a block or file regex stands for the text of the named group in `find`.
"""

import fnmatch
import json
import os
import re
import sys
from pathlib import Path

SKIP_DIRS = {
    "node_modules", "build", "dist", "out", "coverage", "vendor", "venv", "Pods", "target", "__pycache__", "site-packages"
}  # fmt: skip
GENERATED = re.compile(r"\.(g|freezed|min|generated)\.\w+$")
TEST_FILE = re.compile(r"(^|/)(tests?|__tests__|e2e|specs?|integration_test)/|[._](test|spec)\.|(^|/)(test_|conftest)")
STRINGS = r"\"(?:\\.|[^\"\\\n])*\"|'(?:\\.|[^'\\\n])*'"
HASH = (r"#[^\n]*", r"\"\"\"[\s\S]*?\"\"\"|'''[\s\S]*?'''|" + STRINGS)
SLASH = (r"(?<!:)//[^\n]*|/\*[\s\S]*?\*/", r"'''[\s\S]*?'''|`(?:\\.|[^`\\])*`|" + STRINGS)
SYNTAX = {
    ".py": HASH,
    ".toml": HASH,
    ".sql": (r"--[^\n]*|/\*[\s\S]*?\*/", STRINGS),
    ".css": (r"/\*[\s\S]*?\*/", STRINGS),
    ".html": (r"<!--[\s\S]*?-->", STRINGS),
    ".md": (r"<!--[\s\S]*?-->|```[\s\S]*?```", r"(?!)"),
    **dict.fromkeys((".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".dart", ".scss"), SLASH),
    ".rs": (SLASH[0], r"\"(?:\\.|[^\"\\])*\""),
}
PAIRS = {"(": ")", "[": "]", "{": "}"}


def blank(text):
    return re.sub(r"[^\n]", " ", text)


def views(text, suffix):
    """Return the text without comments, and without comments and strings, at the same offsets."""
    comment, string = SYNTAX.get(suffix, (r"(?m)^\s*#[^\n]*", r"(?!)"))
    token = re.compile(f"(?P<string>{string})|(?P<comment>{comment.replace('(?m)', '')})", re.MULTILINE)
    code = token.sub(lambda m: m[0] if m["string"] else blank(m[0]), text)
    shape = token.sub(lambda m: blank(m[0]), text)
    return code, shape


def indent_end(code, start):
    """Return the end of the Python block whose header line holds `start`."""
    line = code.rfind("\n", 0, start) + 1
    depth = len(code[line:]) - len(code[line:].lstrip(" \t"))
    for m in re.compile(r"^([ \t]*)\S", re.MULTILINE).finditer(code, start):
        if m.start() > start and len(m[1]) <= depth:
            return m.start()
    return len(code)


def tag_end(shape, start):
    depth = 0
    for i in range(start, len(shape)):
        depth += (shape[i] == "{") - (shape[i] == "}")
        if shape[i] == ">" and depth == 0:
            return i + 1
    return len(shape)


def bracket_end(shape, start):
    stack = []
    for i in range(start, len(shape)):
        if shape[i] in PAIRS:
            stack.append(PAIRS[shape[i]])
        elif stack and shape[i] == stack[-1]:
            stack.pop()
            if not stack:
                return i + 1
    return len(shape)


def block_of(m, code, shape, suffix, kind=None):
    """Return the span of the block that match `m` opens."""
    if kind == "tag":
        return m.start(), tag_end(shape, m.start())
    if kind:
        closing = shape.find(f"</{kind}>", m.start())
        return m.start(), closing if closing >= 0 else tag_end(shape, m.start())
    if suffix == ".py" and m[0].rstrip().endswith(":"):
        return m.start(), indent_end(code, m.start() + len(m[0].rstrip()) - 1)
    return m.start(), bracket_end(shape, max(m.start(), m.end() - 1))


def is_found(rule, m, code, shape, suffix):
    names = {k: re.escape(v) for k, v in m.groupdict().items() if v}

    def has(key, text):
        pattern = re.sub(r"\{([a-z]\w*)\}", lambda n: names.get(n[1], n[0]), rule[key])
        return re.search(pattern, text, re.MULTILINE)

    start = code.rfind("\n", 0, m.start()) + 1
    end = code.find("\n", m.end())
    if "line_lacks" in rule and has("line_lacks", code[start : end if end >= 0 else None]):
        return False
    if "inside" in rule:
        opened = re.finditer(rule["inside"], code, re.MULTILINE)
        spans = [block_of(o, code, shape, suffix) for o in opened if o.start() < m.start()]
        if not any(a < m.start() < b for a, b in spans):
            return False
    if "block_has" in rule or "block_lacks" in rule:
        a, b = block_of(m, code, shape, suffix, rule.get("block"))
        if "block_has" in rule and not has("block_has", code[a:b]):
            return False
        if "block_lacks" in rule and has("block_lacks", code[a:b]):
            return False
    if "file_has" in rule and not has("file_has", code):
        return False
    return not ("file_lacks" in rule and has("file_lacks", code))


def applies(rule, rel):
    if not any(fnmatch.fnmatch(rel.rsplit("/", 1)[-1], pattern) for pattern in rule["files"]):
        return False
    if bool(TEST_FILE.search(rel)) != (rule.get("tests") == "only"):
        return False
    return "path" not in rule or bool(re.search(rule["path"], rel))


def scan(rel, text, rules):
    """Return (line, rule number) for each finding in one file."""
    suffix = Path(rel).suffix
    code, shape = views(text, suffix)
    lines = text.split("\n")
    found = set()
    for number, rule in enumerate(rules):
        accepted = re.compile(rf"basics-ok: {rule['tag']}[^\w\n]+\w")
        for m in re.finditer(rule["find"], code, re.MULTILINE):
            line = code.count("\n", 0, m.start() + len(m[0]) - len(m[0].lstrip())) + 1
            near = "\n".join(lines[max(0, line - 2) : line])
            if not accepted.search(near) and is_found(rule, m, code, shape, suffix):
                found.add((line, number))
    return sorted(found)


def files_under(arg):
    """Yield each file with the path its rules are matched against."""
    root = Path(arg)
    if root.is_file():
        full = Path(os.path.abspath(root))
        here = Path.cwd()
        yield root, (full.relative_to(here) if full.is_relative_to(here) else Path(full.name)).as_posix()
        return
    for folder, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith("."))
        for name in sorted(names):
            file = Path(folder, name)
            yield file, file.relative_to(root).as_posix()


def explain(rule, places):
    """Print one broken rule with everything needed to fix it or to argue against it."""
    print(f"{rule['tag']} — {rule['title']}")
    for place in places:
        print(f"  {place}")
    parts = (("Why", "why"), ("What goes wrong", "result"), ("Do this instead", "fix"), ("Cost", "cost"))
    for label, key in parts:
        if rule.get(key):
            print(f"  {label}: {rule[key]}")
    for label, key in (("Fails", "bad"), ("Passes", "good")):
        print(f"  {label}:")
        print("\n".join(f"    {line}" for line in rule[key].rstrip().split("\n")))
    print()


def main(args):
    if not args:
        print("usage: check_basics.py PATH [PATH ...]", file=sys.stderr)
        return 2
    rules = json.loads(Path(__file__).with_name("basics.json").read_text(encoding="utf-8"))
    places = {}
    read = 0
    for arg in args:
        if not Path(arg).exists():
            print(f"error: {arg} does not exist", file=sys.stderr)
            return 2
        for file, rel in files_under(arg):
            active = [rule for rule in rules if applies(rule, rel)]
            if not active or GENERATED.search(rel):
                continue
            try:
                text = file.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError) as error:
                print(f"warning: {file} was not read: {error}", file=sys.stderr)
                continue
            read += 1
            for line, number in scan(rel, text, active):
                places.setdefault(rules.index(active[number]), []).append(f"{file}:{line}")
    for index in sorted(places):
        explain(rules[index], places[index])
    hits = sum(map(len, places.values()))
    print(f"read {read} files, {hits} findings", file=sys.stderr)
    return 2 if read == 0 else 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
