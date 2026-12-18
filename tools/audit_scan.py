#!/usr/bin/env python
"""Mechanical checks for the SYRIAbnb app auditor. Fast, offline, no AI, no network.

    python tools/audit_scan.py        # a summary on screen, the details in docs/audits/scan-latest.json

These are candidates, not verdicts: the app-auditor agent (.claude/agents/app-auditor.md)
looks at each one, reads the code and decides. A matched secret is never printed, only
the file and line.
"""

import ast
import json
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "backend" / "app"
TESTS = ROOT / "backend" / "tests"
SRC = ROOT / "frontend" / "src"
OUT = ROOT / "docs" / "audits" / "scan-latest.json"
KEEP = 40  # examples kept per check in the JSON
SHOW = 3  # examples printed per check
TEXT_EXT = {".py", ".js", ".jsx", ".ts", ".tsx", ".json", ".md", ".txt", ".html", ".css", ".yml", ".yaml", ".toml", ".cfg", ".ini"}
METHODS = {"get", "post", "put", "patch", "delete"}
WRITES = {"post", "put", "patch", "delete"}
# Public on purpose: signing up and in, guest checkout, quotes, the assistant and the trip reader.
PUBLIC_BY_DESIGN = ("/api/auth/", "/quote", "/bookings", "/api/assistant", "/api/trip-builder/parse")
ORDER = {"high": 0, "medium": 1, "low": 2, "info": 3}

findings: dict[str, dict] = {}


def text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def line_of(src: str, index: int) -> int:
    return src.count("\n", 0, index) + 1


def add(check: str, title: str, severity: str, items: list[dict], note: str = "") -> None:
    findings[check] = {"title": title, "severity": severity, "count": len(items), "note": note, "items": items[:KEEP]}


def tracked_files() -> list[Path]:
    try:
        out = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout
        return [ROOT / f for f in out.split("\n") if f]
    except Exception:
        skip = {"node_modules", ".venv", "dist", "dist-demo", "__pycache__", ".git"}
        return [p for p in ROOT.rglob("*") if p.is_file() and not skip & set(p.parts)]


# ---- backend ----


def check_routes() -> None:
    routes = []
    for path in sorted(APP.rglob("*.py")):
        try:
            tree = ast.parse(text(path))
        except SyntaxError:
            continue
        prefixes, protected = {}, set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Assign) and isinstance(node.value, ast.Call) and getattr(node.value.func, "id", "") == "APIRouter":
                for target in node.targets:
                    if not isinstance(target, ast.Name):
                        continue
                    for kw in node.value.keywords:
                        if kw.arg == "prefix" and isinstance(kw.value, ast.Constant):
                            prefixes[target.id] = kw.value.value
                        if kw.arg == "dependencies" and "require_" in ast.unparse(kw.value):
                            protected.add(target.id)
        for node in ast.walk(tree):
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            for dec in node.decorator_list:
                if not (isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute) and dec.func.attr in METHODS
                        and isinstance(dec.func.value, ast.Name) and dec.args):
                    continue
                router, arg = dec.func.value.id, dec.args[0]
                sub = arg.value if isinstance(arg, ast.Constant) else re.sub(r"^f['\"]|['\"]$", "", ast.unparse(arg))
                signature = ast.unparse(node.args) + " " + " ".join(ast.unparse(k.value) for k in dec.keywords if k.arg == "dependencies")
                if router in protected or re.search(r"Depends\((?:\w+\.)?require_\w+", signature):
                    auth = "required"
                elif "optional_user" in signature:
                    auth = "optional"
                else:
                    auth = "none"
                returns_list = ast.unparse(node.returns).startswith("list[") if node.returns else False
                returns_list = returns_list or any(k.arg == "response_model" and ast.unparse(k.value).startswith("list[") for k in dec.keywords)
                bounded = any(re.search(rf"\b{name}\b\s*:", signature) for name in ("limit", "page", "offset", "cursor", "skip", "per_page"))
                routes.append({"method": dec.func.attr, "path": prefixes.get(router, "") + sub, "file": rel(path), "line": node.lineno,
                               "auth": auth, "list": returns_list, "bounded": bounded})

    open_writes = [r for r in routes if r["method"] in WRITES and r["auth"] == "none" and not any(p in r["path"] for p in PUBLIC_BY_DESIGN)]
    add("open_writes", "Write endpoints that need no sign-in (outside the public-by-design ones)", "high",
        [{"file": r["file"], "line": r["line"], "note": f'{r["method"].upper()} {r["path"]}'} for r in open_writes],
        "Check each: is it meant to be open? If not, add Depends(require_user/host/admin).")
    optional = [r for r in routes if r["method"] in WRITES and r["auth"] == "optional" and not any(p in r["path"] for p in PUBLIC_BY_DESIGN)]
    add("optional_writes", "Write endpoints where sign-in is optional (guest checkout?)", "medium",
        [{"file": r["file"], "line": r["line"], "note": f'{r["method"].upper()} {r["path"]}'} for r in optional])

    unbounded = [r for r in routes if r["method"] == "get" and r["list"] and not r["bounded"]]
    add("unbounded_lists", "List endpoints with no limit or paging", "medium",
        [{"file": r["file"], "line": r["line"], "note": f'GET {r["path"]}'} for r in unbounded],
        "Fine while the lists are small; a problem once there are thousands of places, bookings or messages.")

    tests = "\n".join(text(p) for p in TESTS.rglob("*.py")) if TESTS.exists() else ""
    untested = []
    for r in routes:
        static = re.split(r"[{]", r["path"])[0].rstrip("/")
        if static and static not in tests:
            untested.append({"file": r["file"], "line": r["line"], "note": f'{r["method"].upper()} {r["path"]}'})
    add("untested_routes", "Routes whose path never appears in the backend tests", "medium", untested,
        f"Of {len(routes)} routes. A path can be tested through a helper, so confirm before listing it.")


def check_n_plus_one() -> None:
    items, seen = [], set()
    for path in APP.rglob("*.py"):
        if "demo" in path.name or path.name.startswith("load_"):
            continue
        try:
            tree = ast.parse(text(path))
        except SyntaxError:
            continue
        for node in ast.walk(tree):
            if isinstance(node, (ast.For, ast.AsyncFor)):
                body = node.body
            elif isinstance(node, (ast.ListComp, ast.SetComp, ast.GeneratorExp)):
                body = [node.elt]
            elif isinstance(node, ast.DictComp):
                body = [node.value]
            else:
                continue
            for stmt in body:
                for sub in ast.walk(stmt):
                    if (isinstance(sub, ast.Call) and isinstance(sub.func, ast.Attribute) and sub.func.attr in {"get", "scalar", "scalars", "execute", "query"}
                            and isinstance(sub.func.value, ast.Name) and sub.func.value.id in {"db", "session"}):
                        key = (rel(path), node.lineno)
                        if key not in seen:
                            seen.add(key)
                            items.append({"file": key[0], "line": key[1], "note": f"db.{sub.func.attr}() inside a loop"})
    for path in APP.rglob("models.py"):
        src = text(path)
        for m in re.finditer(r"object_session\(", src):
            items.append({"file": rel(path), "line": line_of(src, m.start()), "note": "a model property queries the database (runs once per row when a list is built)"})
    add("n_plus_one", "Database queries inside loops or per-row properties (N+1)", "medium", items,
        "Slow on long lists; fix with one joined or batched query.")


# ---- frontend ----


def tags(src: str, name: str):
    """The opening JSX tags of one element name: (start, text, end)."""
    for m in re.finditer(rf"<{name}(?=[\s/>])", src):
        i, depth, quote = m.end(), 0, None
        while i < len(src):
            c = src[i]
            if depth == 0 and quote:
                if c == quote:
                    quote = None
            elif depth == 0 and c in "\"'":
                quote = c
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
            elif c == ">" and depth == 0:
                break
            i += 1
        yield m.start(), src[m.start():i + 1], i + 1


def check_frontend() -> None:
    files = [p for p in SRC.rglob("*.jsx") if "i18n" not in p.parts]
    no_alt, icon_buttons, click_divs, blank_links, raw_attrs, raw_text = [], [], [], [], [], []
    for path in files:
        src = text(path)
        for start, tag, _ in tags(src, "img"):
            if "alt=" not in tag:
                no_alt.append({"file": rel(path), "line": line_of(src, start), "note": "<img> without alt"})
        for start, tag, end in tags(src, "button"):
            close = src.find("</button>", end)
            inner = re.sub(r"<[^>]*>", "", src[end:close if close > 0 else end])
            if not inner.strip() and "{" not in inner and not re.search(r"aria-label|title=|aria-labelledby", tag):
                icon_buttons.append({"file": rel(path), "line": line_of(src, start), "note": "icon-only <button> without aria-label"})
        for name in ("div", "span"):
            for start, tag, _ in tags(src, name):
                if "onClick" in tag and not re.search(r"role=|tabIndex", tag):
                    click_divs.append({"file": rel(path), "line": line_of(src, start), "note": f"<{name}> with onClick, not reachable by keyboard"})
        for start, tag, _ in tags(src, "a"):
            if 'target="_blank"' in tag and "rel=" not in tag:
                blank_links.append({"file": rel(path), "line": line_of(src, start), "note": 'target="_blank" without rel="noopener"'})
        for m in re.finditer(r'\b(placeholder|aria-label|title|alt)="([^"{}]*[A-Za-z]{3,}[^"{}]*)"', src):
            raw_attrs.append({"file": rel(path), "line": line_of(src, m.start()), "note": f'{m.group(1)}="{m.group(2)[:40]}" (English text not from i18n)'})
        for m in re.finditer(r">\s*([A-Z][A-Za-z']+(?:\s+[A-Za-z'.,!?:-]+){1,})\s*<", src):
            raw_text.append({"file": rel(path), "line": line_of(src, m.start()), "note": f'"{m.group(1)[:50]}" (English text not from i18n)'})
    add("img_no_alt", "Images without an alt attribute", "low", no_alt)
    add("icon_buttons", "Icon-only buttons with no accessible name", "medium", icon_buttons, "Screen readers announce just 'button'.")
    add("click_divs", "Clickable div/span that a keyboard cannot reach", "medium", click_divs)
    add("blank_links", "Links opening a new tab without rel=noopener", "low", blank_links)
    add("raw_text", "English text written straight into the pages instead of the four-language files", "medium", raw_text + raw_attrs,
        "Arabic, French and German users see English there. Some hits are code, not text: confirm.")

    page_files = [p for p in (SRC / "pages").glob("*.jsx") if p.name not in {"Home.jsx", "Assistant.jsx", "HostGate.jsx"}]
    add("no_back", "Pages with no back link", "low",
        [{"file": rel(p), "line": 1, "note": "no BackLink or back link"} for p in page_files if "BackLink" not in text(p) and 'className="back"' not in text(p)])

    storage = []
    for path in SRC.rglob("*"):
        if path.suffix not in {".js", ".jsx"} or "i18n" in path.parts:
            continue
        src = text(path)
        consts = dict(re.findall(r"const\s+([A-Z_]+)\s*=\s*['\"]([^'\"]+)['\"]", src))
        for m in re.finditer(r"(local|session)Storage\.(setItem|getItem)\(\s*([^,)]+)", src):
            key = m.group(3).strip().strip("'\"`")
            key = consts.get(key, key)
            personal = bool(re.search(r"people|journey|family|phone|name|email|token", key, re.I))
            if m.group(2) == "setItem":
                storage.append({"file": rel(path), "line": line_of(src, m.start()), "note": f"{m.group(1)}Storage key '{key}'" + ("  <- may hold personal details" if personal else "")})
    add("browser_storage", "What the app keeps in the browser (check for personal details)", "medium", storage,
        "Names and phone numbers kept in localStorage stay on a shared device after sign-out.")


def check_pages_translations() -> None:
    node = r"""
const { pathToFileURL } = await import('node:url'); const fs = await import('node:fs'); const path = await import('node:path');
const dir = process.argv[1];
const flat = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o ?? {})) { const key = p ? p + '.' + k : k;
  if (typeof v === 'string') out[key] = v; else if (Array.isArray(v)) v.forEach((x, i) => { if (typeof x === 'string') out[key + '.' + i] = x });
  else if (v && typeof v === 'object') flat(v, key, out) } return out };
const result = [];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
  try {
    const mod = (await import(pathToFileURL(path.join(dir, f)).href)).default;
    if (!mod?.en) continue;
    const en = flat(mod.en), fr = flat(mod.fr), de = flat(mod.de), ar = flat(mod.ar);
    const same = (other) => Object.entries(en).filter(([k, v]) => /\s/.test(v.trim()) && v.length >= 12 && other[k] === v).map(([k]) => k);
    const noArabic = Object.entries(ar).filter(([, v]) => !/[؀-ۿ]/.test(v) && /[A-Za-z]{4,}/.test(v) && v.length > 12).map(([k]) => k);
    result.push({ file: f, total: Object.keys(en).length, fr: same(fr), de: same(de), ar: noArabic });
  } catch (e) { result.push({ file: f, error: String(e).slice(0, 120) }) }
}
console.log(JSON.stringify(result));
"""
    folder = SRC / "i18n" / "features"
    try:
        out = subprocess.run(["node", "--input-type=module", "-e", node, str(folder)], capture_output=True, text=True, timeout=60)
        rows = json.loads(out.stdout.strip().splitlines()[-1])
    except Exception as error:
        add("translations", "Translation check skipped", "info", [], f"Could not run node: {error}")
        return
    items = []
    for row in rows:
        if row.get("error"):
            items.append({"file": f"frontend/src/i18n/features/{row['file']}", "line": 1, "note": f"could not load: {row['error']}"})
            continue
        for lang, label in (("fr", "same as English in French"), ("de", "same as English in German"), ("ar", "no Arabic letters in Arabic")):
            if row[lang]:
                items.append({"file": f"frontend/src/i18n/features/{row['file']}", "line": 1, "note": f"{len(row[lang])} of {row['total']} strings {label}, e.g. {', '.join(row[lang][:3])}"})
    add("translations", "Strings that look untranslated (identical to English, or no Arabic in Arabic)", "medium", items,
        "Multi-word strings only. Some are names or product terms: confirm. Also: French and German were written by an AI, not a native speaker.")


# ---- the whole repository ----


def check_repo() -> None:
    secrets, risky, todos, big, passwords = [], [], [], [], []
    secret_patterns = {
        "gemini-ai-studio-key": r"\bAQ\.[A-Za-z0-9_\-]{30,}", "google-api-key": r"AIza[0-9A-Za-z_\-]{30,}",
        "openai-style-key": r"\bsk-[A-Za-z0-9]{24,}", "anthropic-key": r"sk-ant-[A-Za-z0-9_\-]{20,}",
        "private-key-block": r"-----BEGIN [A-Z ]*PRIVATE KEY-----", "github-token": r"gh[pousr]_[A-Za-z0-9]{30,}",
    }
    risky_patterns = {  # name: (pattern, only these extensions)
        "cors-wildcard": (r"allow_origins\s*=\s*\[\s*[\"']\*[\"']", {".py"}),
        "python-eval-exec": (r"(?<![\w.])(eval|exec)\(", {".py"}),
        "shell-true": (r"shell\s*=\s*True", {".py"}),
        "tls-verify-off": (r"verify\s*=\s*False", {".py"}),
        "raw-html": (r"dangerouslySetInnerHTML|\.innerHTML\s*=", {".js", ".jsx"}),
        "sql-from-string": (r"\btext\(\s*f[\"']", {".py"}),
        "debug-on": (r"debug\s*=\s*True", {".py"}),
    }
    for path in tracked_files():
        if path.suffix not in TEXT_EXT or not path.exists():
            continue
        parts = set(path.parts)
        if parts & {"node_modules", "dist", "dist-demo", "demo-data", "assets", "docs"} or path.name.endswith(("lock.json", ".lock")) or path.stat().st_size > 1_000_000:
            continue
        src = text(path)
        n_lines = src.count("\n") + 1
        if path.suffix in {".py", ".jsx", ".js"} and n_lines > 500 and "i18n" not in parts:
            big.append({"file": rel(path), "line": 1, "note": f"{n_lines} lines"})
        for name, pattern in secret_patterns.items():
            for m in re.finditer(pattern, src):
                secrets.append({"file": rel(path), "line": line_of(src, m.start()), "note": f"looks like a {name} (value not shown)"})
        for name, (pattern, exts) in risky_patterns.items():
            if path.suffix in exts:
                for m in re.finditer(pattern, src):
                    risky.append({"file": rel(path), "line": line_of(src, m.start()), "note": name})
        if not parts & {"tests", "tools", "i18n"} and path.suffix in {".py", ".js", ".jsx"}:
            for m in re.finditer(r"(?i)\bpassword\s*[:=]\s*[\"'][^\"'\s]{8,}[\"']", src):
                passwords.append({"file": rel(path), "line": line_of(src, m.start()), "note": "a password written in the code"})
        if path.suffix in {".py", ".js", ".jsx"} and "tools" not in parts:
            for m in re.finditer(r"(?:#|//)\s*(TODO|FIXME|HACK|XXX)\b(.{0,60})", src):
                todos.append({"file": rel(path), "line": line_of(src, m.start()), "note": f"{m.group(1)}{m.group(2)}"})
    add("secrets", "Keys or tokens that look committed to git", "high", secrets, "Rotate any real key and remove it from history.")
    add("risky_code", "Risky code patterns", "high", risky)
    add("code_passwords", "Passwords written in code", "medium", passwords, "Demo accounts must never be created on a real server.")
    add("todos", "TODO, FIXME and HACK comments", "low", todos)
    add("big_files", "Very long files (hard to change safely)", "low", big)


def check_dependencies_and_build() -> None:
    items = []
    req = ROOT / "backend" / "requirements.txt"
    if req.exists():
        loose = [l.strip() for l in text(req).splitlines() if l.strip() and not l.startswith("#") and "==" not in l]
        items.append({"file": "backend/requirements.txt", "line": 1, "note": f"{len(loose)} Python packages are not pinned to one version: {', '.join(loose[:6])}"})
    pkg = ROOT / "frontend" / "package.json"
    if pkg.exists():
        data = json.loads(text(pkg))
        deps = {**data.get("dependencies", {}), **data.get("devDependencies", {})}
        items.append({"file": "frontend/package.json", "line": 1, "note": f"{len(deps)} npm packages; lock file {'present' if (ROOT / 'frontend' / 'package-lock.json').exists() else 'MISSING'}"})
    add("dependencies", "Dependencies", "low", items, "Run `pip-audit` and `npm audit` (they need the internet) for known security holes.")
    assets = ROOT / "frontend" / "dist" / "assets"
    sizes = sorted(((p.stat().st_size // 1024, p.name) for p in assets.glob("*.js")), reverse=True) if assets.exists() else []
    add("bundle", "Biggest JavaScript files in the last build", "medium" if sizes and sizes[0][0] > 500 else "info",
        [{"file": f"frontend/dist/assets/{name}", "line": 1, "note": f"{kb} KB"} for kb, name in sizes[:5]],
        "Over ~500 KB in one file is slow on weak connections; split pages with lazy imports. Empty = no build yet (run `npm run build`).")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    for check in (check_routes, check_n_plus_one, check_frontend, check_pages_translations, check_repo, check_dependencies_and_build):
        try:
            check()
        except Exception as error:  # one failing check must not hide the others
            findings[check.__name__] = {"title": f"{check.__name__} failed", "severity": "info", "count": 0, "note": str(error), "items": []}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"date": date.today().isoformat(), "findings": findings}, indent=1, ensure_ascii=False), encoding="utf-8")
    total = sum(f["count"] for f in findings.values())
    print(f"SYRIAbnb scan {date.today()}: {len(findings)} checks, {total} candidates (details: {rel(OUT)})\n")
    for key, f in sorted(findings.items(), key=lambda kv: (ORDER[kv[1]["severity"]], -kv[1]["count"])):
        print(f"[{f['severity']:6}] {f['count']:4}  {f['title']}")
        for item in f["items"][:SHOW]:
            print(f"                 {item['file']}:{item['line']}  {item['note']}")
        if f["note"] and f["count"]:
            print(f"                 note: {f['note']}")


if __name__ == "__main__":
    main()
