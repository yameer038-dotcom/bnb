#!/usr/bin/env python
"""Bug-finding checks for the SYRIAbnb code. Offline, no AI. For the bug-hunter agent and for you.

    python tools/code_check.py            # a summary, the details in docs/audits/lint-latest.json

Runs: Python syntax (compileall), Ruff on the backend, ESLint on the frontend, and two checks
no linter does: translation keys a screen uses that some language lacks, and error codes the
server sends that no language can show. Every hit is a candidate: read the code and decide.
"""

import json
import re
import subprocess
import sys
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
OUT = ROOT / "docs" / "audits" / "lint-latest.json"
KEEP = 400  # hits kept per tool in the JSON
SHOW = 6  # examples printed per tool


def run(command: list[str], cwd: Path, timeout: int = 180) -> subprocess.CompletedProcess:
    return subprocess.run(command, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, shell=(sys.platform == "win32" and command[0] in {"npx", "npm"}))


def rel(path: str | Path) -> str:
    try:
        return Path(path).resolve().relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def check_syntax() -> dict:
    done = run([sys.executable, "-m", "compileall", "-q", "app", "tests"], BACKEND)
    return {"title": "Python syntax (compileall)", "ok": done.returncode == 0, "hits": [] if done.returncode == 0 else [{"note": done.stdout[-500:] + done.stderr[-500:]}]}


def check_ruff() -> dict:
    done = run([sys.executable, "-m", "ruff", "check", ".", "--output-format", "json", "--exit-zero"], BACKEND)
    try:
        data = json.loads(done.stdout)
    except json.JSONDecodeError:
        return {"title": "Ruff (Python)", "ok": False, "hits": [{"note": "Ruff is not installed: pip install ruff"}]}
    hits = [{"file": rel(d["filename"]), "line": d["location"]["row"], "rule": d["code"], "note": d["message"]} for d in data]
    return {"title": "Ruff (Python)", "ok": True, "counts": dict(Counter(h["rule"] for h in hits)), "hits": hits[:KEEP]}


def check_eslint() -> dict:
    done = run(["npx", "eslint", "src", "-f", "json"], FRONTEND, timeout=240)
    try:
        data = json.loads(done.stdout)
    except json.JSONDecodeError:
        return {"title": "ESLint (React)", "ok": False, "hits": [{"note": "ESLint did not run: npm install in frontend"}]}
    hits = [{"file": rel(f["filePath"]), "line": m.get("line", 1), "rule": m.get("ruleId") or "parse-error", "severity": "error" if m["severity"] == 2 else "warning", "note": m["message"]}
            for f in data for m in f["messages"]]
    return {"title": "ESLint (React)", "ok": True, "counts": dict(Counter(h["rule"] for h in hits)), "hits": hits[:KEEP]}


NODE = r"""
const { pathToFileURL } = await import('node:url'); const fs = await import('node:fs'); const path = await import('node:path');
const [root] = process.argv.slice(1);
const { LANGUAGES, loadStrings } = await import(pathToFileURL(path.join(root, 'src/i18n/languages.js')).href);
await Promise.all(Object.keys(LANGUAGES).map(loadStrings)); // only the language in use is loaded by default
const has = (o, p) => p.split('.').reduce((x, k) => (x !== undefined && x !== null && typeof x === 'object' ? x[k] : undefined), o);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'i18n' ? [] : walk(path.join(d, e.name))) : /\.jsx?$/.test(e.name) ? [path.join(d, e.name)] : []);
const missing = [];
for (const file of walk(path.join(root, 'src'))) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/(?<![\w.$])t\.([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)/g)) {
    const key = m[1];
    // t.a.b.replace(...) is a string method on t.a.b, not a key.
    const parent = key.includes('.') ? key.slice(0, key.lastIndexOf('.')) : null;
    const langs = Object.keys(LANGUAGES).filter((l) => has(LANGUAGES[l].strings, key) === undefined
      && !(parent && typeof has(LANGUAGES[l].strings, parent) === 'string'));
    if (langs.length) missing.push({ file: path.relative(path.join(root, '..'), file).replaceAll('\\', '/'), line: src.slice(0, m.index).split('\n').length, key, langs });
  }
}
const errors = Object.fromEntries(Object.keys(LANGUAGES).map((l) => [l, Object.keys(LANGUAGES[l].strings.errors ?? {})]));
console.log(JSON.stringify({ missing, errors }));
"""


def check_translations() -> list[dict]:
    try:
        run(["node", "scripts/make-i18n-bundles.mjs"], FRONTEND, timeout=60)  # the language files the app downloads
        done = run(["node", "--input-type=module", "-e", NODE, str(FRONTEND)], ROOT, timeout=60)
        data = json.loads(done.stdout.strip().splitlines()[-1])
    except Exception as error:
        return [{"title": "Translation checks", "ok": False, "hits": [{"note": f"could not run node: {error}"}]}]
    keys = [{"file": m["file"], "line": m["line"], "rule": "missing-key", "note": f"t.{m['key']} is missing in: {', '.join(m['langs'])}"} for m in data["missing"]]
    codes: dict[str, str] = {}
    for path in (BACKEND / "app").rglob("*.py"):
        text = path.read_text(encoding="utf-8", errors="replace")
        for m in re.finditer(r"HTTPException\(\s*\d+\s*,\s*[\"']([a-z0-9_]+)[\"']", text):
            codes.setdefault(m.group(1), f"{rel(path)}:{text.count(chr(10), 0, m.start()) + 1}")
    gaps = []
    for code, where in sorted(codes.items()):
        langs = [lang for lang, known in data["errors"].items() if code not in known]
        if langs:
            file, line = where.rsplit(":", 1)
            gaps.append({"file": file, "line": int(line), "rule": "error-code-without-text", "note": f"the server sends '{code}'; no message in: {', '.join(langs)} (people see a generic error)"})
    return [
        {"title": "Translation keys used by screens but missing in a language", "ok": True, "hits": keys[:KEEP]},
        {"title": "Server error codes with no message in some language", "ok": True, "hits": gaps[:KEEP]},
    ]


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    results = [check_syntax(), check_ruff(), check_eslint(), *check_translations()]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"date": date.today().isoformat(), "results": results}, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"SYRIAbnb code check {date.today()} (details: {rel(OUT)})\n")
    for r in results:
        status = "OK " if r["ok"] and not r["hits"] else f"{len(r['hits']):3}"
        print(f"[{status}] {r['title']}")
        if r.get("counts"):
            print("        " + ", ".join(f"{n} {rule}" for rule, n in sorted(r["counts"].items(), key=lambda kv: -kv[1])[:8]))
        for h in r["hits"][:SHOW]:
            where = f"{h['file']}:{h['line']}  " if h.get("file") else ""
            print(f"        {where}{h.get('rule', '')} {h['note'][:110]}")


if __name__ == "__main__":
    main()
