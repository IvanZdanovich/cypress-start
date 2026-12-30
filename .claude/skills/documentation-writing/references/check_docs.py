#!/usr/bin/env python3
"""Check Markdown docs for defects that common prose and Markdown linters miss.

usage: check_docs.py [--skip RULE,...] [--exclude GLOB,...] PATH...
PATH is a Markdown file or a folder searched for *.md. Prints `file:line: RULE message`
and exits 1 when anything is found. Standard library only.

Rules:
  FILLER             filler and hype phrases ("it is important to note", "let's dive in")
  PLACEHOLDER        TODO, TBD, FIXME, XXX or lorem ipsum left in published text
  VAGUE_HEADING      a heading that names no topic or task ("Notes", "Other", "Miscellaneous")
  HEADING_DECORATION emoji in a heading
  HEADING_SKIP       a heading level skipped (H2 followed by H4)
  FENCE_NO_LANG      a fenced code block with no language
  EXAMPLE_INVALID    a python or json example that does not parse (json fragments are skipped)
  LONG_SENTENCE      a sentence over 30 words
  LONG_PARAGRAPH     a paragraph over 100 words
  BROKEN_LOCAL_LINK  a relative link to a file that does not exist; skip it for static-site sources
  DUPLICATE          the same sentence of 8+ words, or the same multi-line code block, in two files;
                     exclude generated folders with --exclude
"""

import ast
import fnmatch
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

FILLER = re.compile(
    r"\b(in today's (fast-paced|digital|modern|ever-changing)|fast-paced world|comprehensive guide|"
    r"everything you need to know|let's (dive|get started)|dive (in|into)|has never been (more|easier)|"
    r"it is (important|worth) (to note|noting)|it's worth noting|it should be noted|"
    r"in this (page|document|guide|section),? we will|without further ado|look no further|unlock the power)\b",
    re.IGNORECASE,
)
VAGUE_HEADING = re.compile(
    r"^(misc(ellaneous)?|other|others|notes?|general|stuff|various|more|details|"
    r"additional (info|information)|more info(rmation)?|info)$",
    re.IGNORECASE,
)
EMOJI = re.compile("[\U0001f300-\U0001faff☀-➿]")
PLACEHOLDER = re.compile(r"\b(TODO|TBD|FIXME|XXX)\b|lorem ipsum", re.IGNORECASE)
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)")
FENCE = re.compile(r"^\s*(```|~~~)(.*)$")

MAX_SENTENCE_WORDS = 30
MAX_PARAGRAPH_WORDS = 100


def prose_of(text):
    """Drop HTML comments, tags and inline code so prose rules see prose only."""
    text = re.sub(r"<!--.*?-->", "", text)
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"`[^`]*`", "CODE", text)


def blocks(lines):
    """Yield (kind, first_line_number, lines) for code fences, headings and paragraphs."""
    i = 0
    while i < len(lines):
        line = lines[i]
        if FENCE.match(line):
            start = i
            i += 1
            while i < len(lines) and not FENCE.match(lines[i]):
                i += 1
            yield "code", start + 1, [FENCE.match(line).group(2).strip()] + lines[start + 1 : i]
            i += 1
            continue
        if HEADING.match(line):
            yield "heading", i + 1, [line]
        elif line.strip() and not line.lstrip().startswith(("|", "<!--")):
            start = i
            while i < len(lines) and lines[i].strip() and not HEADING.match(lines[i]) and not FENCE.match(lines[i]):
                i += 1
            yield "para", start + 1, lines[start:i]
            continue
        i += 1


def is_relative_file_link(target):
    """True for a link to a file next to the page, not a URL, a site route or a template."""
    return bool(target) and "{{" not in target and not re.match(r"^[a-z]+:", target) and not target.startswith("/")


def example_error(lang, code):
    """Return a parse error for a python or json example, or None."""
    try:
        if lang in ("python", "py"):
            ast.parse(code)
        elif lang == "json" and code.lstrip()[:1] in ("{", "["):
            try:
                json.loads(code)
            except ValueError:
                for row in filter(str.strip, code.splitlines()):  # JSON Lines is valid too
                    json.loads(row)
    except (SyntaxError, ValueError) as err:
        return err
    return None


def check_file(path, report, seen):
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    last_level = 0
    for kind, start, body in blocks(lines):
        if kind == "heading":
            m = HEADING.match(body[0])
            level, title = len(m.group(1)), prose_of(m.group(2)).strip()
            if last_level and level > last_level + 1:
                report(path, start, "HEADING_SKIP", f"H{last_level} followed by H{level}")
            last_level = level
            if VAGUE_HEADING.match(title):
                report(path, start, "VAGUE_HEADING", f"'{title}' names no topic or task")
            if EMOJI.search(title):
                report(path, start, "HEADING_DECORATION", "emoji in heading")
        elif kind == "code":
            lang, code = body[0].lower(), "\n".join(body[1:])
            if not lang:
                report(path, start, "FENCE_NO_LANG", "code block names no language")
            err = example_error(lang, code)
            if err:
                where = start + (getattr(err, "lineno", None) or 0)
                report(path, where, "EXAMPLE_INVALID", f"{lang} example does not parse: {str(err).splitlines()[0]}")
            if len(body) > 2 and code.strip():
                seen[("code", " ".join(code.split()))].append((path, start))
        else:
            for offset, raw in enumerate(body):
                n = start + offset
                prose = prose_of(raw)
                for rule, rx in (("FILLER", FILLER), ("PLACEHOLDER", PLACEHOLDER)):
                    m = rx.search(prose)
                    if m:
                        report(path, n, rule, f"'{m.group(0)}'")
                for target in LINK.findall(raw):
                    local = target.split("#")[0]
                    if is_relative_file_link(local) and not (path.parent / local).exists():
                        report(path, n, "BROKEN_LOCAL_LINK", f"{local} does not exist")
                for sentence in re.split(r"(?<=[.!?])\s+", prose.strip()):
                    words = len(sentence.split())
                    if words > MAX_SENTENCE_WORDS:
                        report(path, n, "LONG_SENTENCE", f"{words} words")
            prose = prose_of(" ".join(body))
            if len(prose.split()) > MAX_PARAGRAPH_WORDS:
                report(path, start, "LONG_PARAGRAPH", f"{len(prose.split())} words in one paragraph")
            for sentence in re.split(r"(?<=[.!?])\s+", prose):
                norm = " ".join(sentence.lower().split())
                if len(norm.split()) >= 8:
                    seen[("text", norm)].append((path, start))


def main(argv):
    skip, exclude = set(), []
    while argv and argv[0] in ("--skip", "--exclude"):
        if argv[0] == "--skip":
            skip |= set(argv[1].split(","))
        else:
            exclude += argv[1].split(",")
        argv = argv[2:]
    found = []

    def report(path, line, rule, msg):
        if rule not in skip:
            found.append(f"{path}:{line}: {rule} {msg}")

    files = []
    for arg in argv:
        p = Path(arg)
        files += sorted(p.rglob("*.md")) if p.is_dir() else [p]
    files = [f for f in files if not any(fnmatch.fnmatch(str(f), g) for g in exclude)]
    seen = defaultdict(list)
    for path in files:
        check_file(path, report, seen)
    for (kind, _), places in seen.items():
        paths = {p for p, _ in places}
        if len(paths) > 1:
            for path, line in places:
                others = ", ".join(sorted(str(p) for p in paths if p != path))
                report(path, line, "DUPLICATE", f"same {kind} also in {others}")
    print("\n".join(found))
    print(f"checked {len(files)} files, {len(found)} findings", file=sys.stderr)
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
