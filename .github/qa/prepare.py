"""Build a public package from this run only. Run without portfolio credentials."""
import html
import json
import os
import re
import shutil
import subprocess
import uuid
from zipfile import BadZipFile
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as XML

from playwright_export import export

project = os.environ["GITHUB_REPOSITORY"].split("/")[1]
cpt = project == "crypto-price-trail"
wth = project == "world-time-help"
wave = project == "wavevia-radio"
assert cpt or wth or wave
now = datetime.now(timezone.utc)
jobs = json.loads(os.environ["RESULTS"])
inputs = Path("incoming")
root = Path("bundle")
out = root / "reports" / project
out.mkdir(parents=True)
suites = {}
bad = any(job["result"] == "failure" for job in jobs.values())
missing = any(job["result"] != "success" for job in jobs.values())
fields = ("total", "passed", "failed", "skipped")


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def case(title, status, duration):
    name = str(title)[:200]
    if re.search(r"@|://|[<>]|[A-Za-z0-9_-]{40,}|(?:password|token|secret)\s*[:=]", name, re.I):
        name = "Test case"
    if status not in ("passed", "failed", "skipped", "broken"):
        raise ValueError("Unknown test outcome")
    return name, status, max(0, int(duration))


def junit(folder):
    rows = []
    for f in sorted(folder.rglob("*.xml")):
        doc = XML.parse(f)
        for node in doc.iter("testcase"):
            failed = any(node.find(k) is not None for k in ("failure", "error"))
            state = "failed" if failed else "skipped" if node.find("skipped") is not None else "passed"
            rows.append(case(node.get("name", "Test"), state, float(node.get("time") or 0) * 1000))
    return rows


def mochawesome_cases(suite):
    for test in suite["tests"]:
        state = "passed" if test["pass"] else "failed" if test["fail"] else "skipped"
        yield case(test["title"], state, test.get("duration") or 0)
    for child in suite["suites"]:
        yield from mochawesome_cases(child)


def cypress(rows, target):
    # Reuse only the already-public native renderer. Rebuild every result.
    source = Path("tools/reports/crypto-price-trail/cypress/index.html").read_text()
    marker = re.search(r'data-raw="([^"]+)"', source)
    template = json.loads(html.unescape(marker[1]))
    def group(title, is_root):
        return dict(uuid=str(uuid.uuid4()), title=title, root=is_root, rootEmpty=False,
                    file="", fullFile="", beforeHooks=[], afterHooks=[], tests=[], suites=[],
                    passes=[], failures=[], pending=[], skipped=[], duration=0, _timeout=0)
    parent = group("", True)
    suite = group("Cypress", False)
    parent["suites"].append(suite)
    for title, status, ms in rows:
        uid = str(uuid.uuid4())
        suite[{"passed":"passes", "failed":"failures", "skipped":"skipped"}[status]].append(uid)
        suite["duration"] += ms
        suite["tests"].append({"uuid": uid, "parentUUID": suite["uuid"], "title": title,
            "fullTitle": title, "state": status, "duration": ms, "pass": status == "passed",
            "fail": status == "failed", "pending": False, "skipped": status == "skipped",
            "isHook": False, "timedOut": False, "code": "", "context": None, "err": {}})
    parent["duration"] = suite["duration"]
    stats = dict(suites=1, tests=len(rows), testsRegistered=len(rows), passes=len(suite["passes"]),
                 failures=len(suite["failures"]), skipped=len(suite["skipped"]), pending=0,
                 passPercent=100 * len(suite["passes"]) / len(rows), pendingPercent=0,
                 other=0, hasOther=False, hasSkipped=bool(suite["skipped"]), duration=suite["duration"],
                 start=os.environ["RUN_STARTED"], end=now.isoformat())
    payload = dict(stats=stats, results=[parent], meta=template["meta"])
    target.write_text(source[:marker.start(1)] + html.escape(json.dumps(payload)) + source[marker.end(1):])


def selenium(rows, target):
    tmp = Path("public-allure")
    tmp.mkdir()
    for title, state, _ in rows:
        uid = str(uuid.uuid4())
        result = dict(uuid=uid, name=title, status=state, stage="finished",
                      labels=[dict(name="suite", value="Selenium")])
        result["steps"] = []
        (tmp / (uid + "-result.json")).write_text(json.dumps(result))
    subprocess.run(["npx", "--yes", "allure-commandline@2.34.1", "generate", "--single-file",
                    str(tmp), "-o", "public-html"], check=True)
    shutil.copyfile("public-html/index.html", target)


def browser(key, rows):
    if not rows:
        raise ValueError("No cases")
    status = "failure" if any(r[1] in ("failed","broken") for r in rows) else "success"
    counts = dict(total=len(rows), passed=sum(r[1]=="passed" for r in rows),
                  skipped=sum(r[1]=="skipped" for r in rows))
    counts["failed"] = counts["total"] - counts["passed"] - counts["skipped"]
    if not wth and jobs[key]["result"] != "success":
        status = jobs[key]["result"]
    name = {"selenium":"allure.html","cypress":"mochawesome.html"}.get(key) if wave else "index.html"
    target = out / key / name
    target.parent.mkdir(parents=True, exist_ok=True)
    (selenium if key == "selenium" else cypress)(rows, target)
    suites[key] = dict(**counts, status=status, report=True, href=str(target.relative_to(root)))


def copy_counts(row):
    counts = {k: row[k] for k in fields}
    if not all(type(v) is int and v >= 0 for v in counts.values()) or not counts["total"]:
        raise ValueError("No valid counts")
    if sum(counts[k] for k in fields[1:]) > counts["total"]:
        raise ValueError("Inconsistent counts")
    return counts


def capture(key, fn):
    global missing
    try:
        fn()
    except (OSError, ValueError, KeyError, TypeError, AttributeError, BadZipFile, XML.ParseError, subprocess.CalledProcessError):
        print(f"::warning::No complete public report for {key}")
        suites[key] = dict(status="incomplete", report=False)
        missing = True


def build_browser(key):
    if wth:
        sub = "tests-cypress/results" if key == "cypress" else "tests-selenium/target/surefire-reports"
        rows = junit(inputs / "web-regression-pass-1" / sub)
    elif wave:
        rows = junit(inputs / (key + "-report"))
    elif key == "cypress":
        page = (inputs / "cypress-report/index.html").read_text()
        payload = json.loads(html.unescape(re.search(r'data-raw="([^"]+)"', page)[1]))
        rows = [case for group in payload["results"] for case in mochawesome_cases(group)]
    else:
        rows = []
        for file in sorted((inputs / "selenium-allure-report/data/test-cases").glob("*.json")):
            data = read(file)
            if not data.get("hidden") and not data.get("retry"):
                rows.append(case(data["name"], data["status"], data["time"]["duration"]))
    browser(key, rows)


def world_suite(key):
    base = inputs / "public-qa-site"
    row = read(base / "world-time-help-qa.json")["suites"][key]
    counts = copy_counts(row)
    source = base / "reports/world-time-help" / key
    if not (source / "index.html").is_file():
        raise ValueError("Missing report")
    if key == "unit":
        counts["coverage"] = {k:float(row["coverage"][k]) for k in ("lines","branches","statements","functions")}
    destination = out / key / "index.html"
    destination.parent.mkdir(exist_ok=True)
    if key == "web":
        export(source / "index.html", destination)
    else:
        shutil.copyfile(source / "index.html", destination)
    suites[key] = dict(**counts, report=True, status="failure" if counts["failed"] else "success")


def playwright():
    source = inputs / "playwright-report"
    target = out / "playwright" / ("report.html" if wave else "index.html")
    target.parent.mkdir(exist_ok=True)
    summary = read(inputs / ("weekly-browser-summary" if wave else "quality-summary") / "quality.json")
    counts = copy_counts(summary["suites"]["playwright"])
    export(source / ("playwright-report/index.html" if wave else "index.html"), target)
    state = "failure" if counts["failed"] else jobs["playwright"]["result"]
    suites["playwright"] = dict(**counts, report=True, status=state)


def jmeter():
    source = inputs / "public-load"
    stats = read(source / "statistics.json")["Total"]
    if not (source / "index.html").exists() or not stats["sampleCount"]:
        raise ValueError("No dashboard")
    shutil.copytree(source, out / "jmeter")
    suites["jmeter"] = dict(requests=int(stats["sampleCount"]), errors=int(stats["errorCount"]),
                            medianMs=float(stats["medianResTime"]), report=True)


for tool in ("selenium", "cypress"):
    capture(tool, lambda: build_browser(tool))
if wth:
    for tool in ("unit", "web", "jvm"):
        capture(tool, lambda: world_suite(tool))
    suites["playwright"] = {**suites["web"], "href": "reports/world-time-help/web/"}
else:
    capture("playwright", playwright)
if cpt:
    capture("jmeter", jmeter)
    for tool in ("backend", "frontend"):
        def coverage():
            row = read(inputs / "quality-summary/quality.json")["suites"][tool]
            suites[tool] = {k:int(row[k]) for k in ("covered", "total")}
        capture(tool, coverage)

bad |= any(row.get("failed") or row.get("errors") for row in suites.values())
for row in suites.values():
    if row.get("total") and row.get("skipped") == row["total"]:
        row["status"] = "incomplete"
        missing = True
result = dict(schemaVersion=1, run=int(os.environ["GITHUB_RUN_ID"]), attempt=int(os.environ["GITHUB_RUN_ATTEMPT"]),
              date=now.isoformat(), suites=suites, outcome="Failed" if bad else "Incomplete" if missing else "Passed")
(out / "quality.json").write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
