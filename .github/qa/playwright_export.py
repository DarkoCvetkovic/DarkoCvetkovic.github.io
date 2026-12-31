"""Export the native Playwright report with only public test results."""

import base64
from io import BytesIO
import json
from pathlib import Path
import re
import sys
from zipfile import ZIP_DEFLATED, ZipFile


def fields(value, names):
    return {name: value[name] for name in names.split() if name in value}


def public_test(test, *, detailed=False):
    result = fields(test, "testId title projectName duration outcome ok path")
    location = test["location"]
    result["location"] = {**fields(location, "line column"), "file": Path(location["file"]).name}
    result.update(annotations=[], tags=[], results=[])
    for row in test["results"]:
        outcome = {**fields(row, "duration startTime retry status workerIndex"), "attachments": []}
        if detailed:
            outcome.update(steps=[], errors=[], annotations=[])
        result["results"].append(outcome)
    return result


def export(source, target):
    html = source.read_text(encoding="utf-8")
    marker = re.search(r'<template id="playwrightReportBase64">data:application/zip;base64,([A-Za-z0-9+/=]+)', html)
    if marker is None:
        raise ValueError("Playwright report bundle is missing")

    bundle = BytesIO()
    with ZipFile(BytesIO(base64.b64decode(marker[1]))) as original, ZipFile(bundle, "w", ZIP_DEFLATED) as public:
        summary = json.loads(original.read("report.json"))
        clean_summary = fields(summary, "startTime duration projectNames stats")
        clean_summary.update(metadata={}, options={}, machines=[], errors=[], files=[])
        for file in summary["files"]:
            filename = f"{file['fileId']}.json"
            detail = json.loads(original.read(filename))
            clean_detail = fields(detail, "fileId fileName")
            clean_detail["tests"] = [public_test(test, detailed=True) for test in detail["tests"]]
            public.writestr(filename, json.dumps(clean_detail, ensure_ascii=False))
            clean_summary["files"].append({
                **fields(file, "fileId fileName stats"),
                "tests": [public_test(test) for test in file["tests"]],
            })
        public.writestr("report.json", json.dumps(clean_summary, ensure_ascii=False))

    # Publish data inside the reviewed renderer, never copy scripts from a private run.
    shell = Path("tools") / target.relative_to("bundle")
    html = shell.read_text(encoding="utf-8")
    marker = re.search(r'<template id="playwrightReportBase64">data:application/zip;base64,([A-Za-z0-9+/=]+)', html)
    if not marker:
        raise ValueError("Missing public renderer")
    html = html[:marker.start(1)] + base64.b64encode(bundle.getvalue()).decode() + html[marker.end(1):]
    target.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    export(*map(Path, sys.argv[1:]))
