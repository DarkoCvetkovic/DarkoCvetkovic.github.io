"""Install one scheduled package into a fresh checkout of the public portfolio."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import time

project = os.environ["GITHUB_REPOSITORY"].split("/")[1]
allowed = {
    "world-time-help": {"web", "cypress", "selenium", "unit", "jvm"},
    "wavevia-radio": {"playwright", "selenium", "cypress"},
    "crypto-price-trail": {"playwright", "selenium", "cypress", "jmeter"},
}[project]
site = Path("site")
folder = Path("reports") / project
source = Path("bundle") / folder
target = site / folder
current = target / "quality.json"
data = json.loads((source / "quality.json").read_text())
run = int(os.environ["GITHUB_RUN_ID"]), int(os.environ["GITHUB_RUN_ATTEMPT"])
assert run == (data["run"], data["attempt"])
assert not any(f.is_symlink() or f.name.startswith(".") for f in source.rglob("*"))


def git(*args, check=True):
    return subprocess.run(["git", "-C", str(site), *args], check=check)


git("config", "user.name", "github-actions[bot]")
git("config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com")
for delay in (0, 3, 9):
    if delay:
        time.sleep(delay)
        git("fetch", "origin", "main")
        # Only this job's temporary checkout is reset on concurrent publication.
        git("reset", "--hard", "FETCH_HEAD")
    if current.exists():
        previous = json.loads(current.read_text())
        if (previous.get("run", 0), previous.get("attempt", 0)) >= run:
            print("Already published or superseded")
            break
    for key in allowed:
        if not data["suites"][key].get("report"):
            continue
        dest = target / key
        if dest.exists():
            shutil.rmtree(dest)
        shutil.copytree(source / key, dest)
    paths = [str(folder)]
    if project == "world-time-help":
        path = site / "world-time-help-qa.json"
        old = json.loads(path.read_text())
        appium = old["suites"]["appium"]
        appium.setdefault("date", old["date"])
        data["suites"]["appium"] = appium
        path.write_text(json.dumps(data, indent=2) + "\n")
        paths.append(path.name)
    current.write_text(json.dumps(data, indent=2) + "\n")
    # Keep only the existing report data in sync with the native files.
    snapshot = {"wavevia-radio": "wavevia", "world-time-help": "world", "crypto-price-trail": "quality"}[project]
    page = site / "index.html"
    marker = f'<script type="application/json" id="{snapshot}-snapshot">'
    before, after = page.read_text().split(marker)
    _, end = after.split("</script>", 1)
    body = json.dumps(data, separators=(",", ":")).replace("<", "\\u003c")
    page.write_text(before + marker + body + "</script>" + end)
    paths.append("index.html")
    git("add", "--", *paths)
    git("commit", "-m", f"Refresh {project} QA reports for {data['date'][:10]}")
    if git("push", "origin", "HEAD:main", check=False).returncode == 0:
        break
else:
    raise RuntimeError("Publication failed after three attempts")
