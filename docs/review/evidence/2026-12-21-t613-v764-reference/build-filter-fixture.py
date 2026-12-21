"""Derive the public V7.6.4 filter inputs from the state fixture projection."""

import copy
import http
import json
import pathlib
import sys


def main():
    source, destination = map(pathlib.Path, sys.argv[1:])
    document = json.loads(source.read_text(encoding="utf-8-sig"))
    base = document["transactions"][-1]
    shapes = [
        ("GET", 200, "text/html", 300),
        ("POST", 201, "text/html", 301),
        ("GET", 302, "text/css", 51200),
        ("POST", 400, "text/xml", 51201),
        ("GET", 404, "application/javascript", 102400),
        ("POST", 500, "text/javascript", 102401),
        ("GET", 503, "image/png", 700),
        ("PUT", 202, "application/json", 250),
        ("POST", 200, "image/gif", 210),
        ("GET", 301, "text/plain", 0),
        ("POST", 200, "application/x-javascript", 1000),
        ("HEAD", 405, "text/css", 0),
    ]
    origin = "http://127.0.0.1:8080"
    rows = []
    for index, (method, status, mime, size) in enumerate(shapes):
        row = copy.deepcopy(base)
        route = f"/parity/{index:02d}"
        request = "synthetic POST payload" if method == "POST" else ""
        row.update(
            id=f"public-filter-{index:02d}", sequence=index + 1, method=method,
            statusCode=status, statusText=http.HTTPStatus(status).phrase,
            path=route, query="", url=origin + route, comment="synthetic fixture annotation",
            starred=index % 2 == 0, state="complete",
        )
        row["request"].update(
            contentType="text/plain", bodyStorage="inline", bodySize=len(request),
            bodyPreview=request, headers=[
                {"name": "Content-Type", "value": "text/plain"},
                {"name": "X-Duplicate", "value": "one"},
                {"name": "X-Duplicate", "value": "two"},
            ],
        )
        row["response"].update(
            contentType=mime, bodyStorage="inline", bodySize=size,
            bodyPreview="a" * size, headers=[
                {"name": "Content-Type", "value": mime},
                {"name": "X-Duplicate", "value": "alpha"},
                {"name": "X-Duplicate", "value": "beta"},
            ],
        )
        if status in (301, 302):
            row["redirectUrl"] = origin + "/target"
            row["response"]["headers"].append({"name": "Location", "value": row["redirectUrl"]})
        rows.append(row)
    document["selectedId"] = rows[-1]["id"]
    # Raw response framing makes the requested socket byte counts 299, 300,
    # 301, 51200, and 102400 in the resulting native fixture.
    for index, (basis, size) in enumerate([(0, 195), (0, 196), (0, 197), (2, 51052), (4, 102273)], len(rows)):
        row = copy.deepcopy(rows[basis])
        route = f"/parity/{index:02d}"
        row.update(id=f"public-filter-{index:02d}", sequence=index + 1, url=origin + route, path=route)
        row["response"].update(bodySize=size, bodyPreview="a" * size)
        rows.append(row)
    document["transactions"] = rows
    destination.write_text(json.dumps(document), encoding="utf-8")


if __name__ == "__main__":
    main()
