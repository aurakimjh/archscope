"""Compare the known synthetic straight-line SVG charts after Office rewriting."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET
import zipfile


def text_runs(root):
    return ["".join(node.itertext()) for node in root.iter() if node.tag.rsplit("}", 1)[-1] == "text"]


def points(data):
    tokens = re.findall(r"[A-Za-z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?", data)
    result, index, command, x, y, start = [], 0, None, 0.0, 0.0, (0.0, 0.0)
    while index < len(tokens):
        if tokens[index].isalpha():
            command = tokens[index]
            index += 1
            if command in ("Z", "z"):
                result.append(("Z",))
                x, y = start
                command = None
                continue
        if command not in ("M", "m", "L", "l") or index + 1 >= len(tokens):
            raise ValueError("unsupported synthetic chart path")
        dx, dy = float(tokens[index]), float(tokens[index + 1])
        if not math.isfinite(dx) or not math.isfinite(dy):
            raise ValueError("invalid path coordinate")
        x, y = (x + dx, y + dy) if command.islower() else (dx, dy)
        kind = command.upper()
        result.append((kind, x, y))
        if kind == "M":
            start = (x, y)
            command = "l" if command.islower() else "L"
        index += 2
    return result


def paths(root):
    return [(points(node.attrib["d"]), node.get("fill", "none").lower(), node.get("stroke", "none").lower())
            for node in root.iter() if node.tag.rsplit("}", 1)[-1] == "path"]


def readback(deck, source):
    with zipfile.ZipFile(deck) as archive:
        media = {name: archive.read(name) for name in archive.namelist() if name.startswith("ppt/media/")}
    embedded = [ET.fromstring(raw) for name, raw in media.items() if name.endswith(".svg")]
    hashes = {hashlib.sha256(raw).hexdigest() for name, raw in media.items() if name.endswith(".png")}
    charts, png_matches = [], 0
    units = ("samples", "bytes", "seconds", "milliseconds", "microseconds", "nanoseconds", "unknown")
    for arch in ("amd64", "386"):
        for unit in units:
            original = ET.fromstring((source / f"images-{arch}" / f"{unit}-canvas.svg").read_bytes())
            matches = [node for node in embedded if text_runs(node) == text_runs(original)]
            if len(matches) != 1 or matches[0].get("viewBox") != original.get("viewBox"):
                raise ValueError("Office SVG text, unit, or viewport changed")
            left, right = paths(original), paths(matches[0])
            if len(left) != len(right):
                raise ValueError("Office SVG path count changed")
            maximum = 0.0
            for (a, fill_a, stroke_a), (b, fill_b, stroke_b) in zip(left, right):
                if fill_a != fill_b or stroke_a != stroke_b or len(a) != len(b):
                    raise ValueError("Office SVG paint or path changed")
                for pa, pb in zip(a, b):
                    if pa[0] != pb[0]:
                        raise ValueError("Office SVG path command changed")
                    maximum = max(maximum, *(abs(x - y) for x, y in zip(pa[1:], pb[1:]))) if len(pa) > 1 else maximum
            # Office converts relative lines to absolute coordinates and rounds
            # decimals. 0.01 of a 1199-unit viewport is below one hundredth pixel.
            if maximum > 0.01:
                raise ValueError("Office SVG geometry changed beyond 0.01 source units")
            png_hash = hashlib.sha256((source / f"images-{arch}" / f"{unit}-svg.png").read_bytes()).hexdigest()
            if png_hash not in hashes:
                raise ValueError("Original PNG was not retained")
            png_matches += 1
            charts.append({"architecture": arch, "unit": unit, "textRunsPreserved": True,
                           "viewBoxPreserved": True, "paintPreserved": True,
                           "paths": len(left), "maxCoordinateDifference": maximum})
    return {"passed": True, "scope": "Known synthetic straight-line charts only", "charts": charts,
            "originalPNGsMatched": png_matches, "embeddedSVGs": len(embedded),
            "coordinateToleranceSourceUnits": 0.01, "SVGByteIdentityRequired": False}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--deck", type=Path, required=True)
    parser.add_argument("--source", type=Path, required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(readback(args.deck, args.source), ensure_ascii=False))
    except (ValueError, OSError, ET.ParseError, zipfile.BadZipFile) as error:
        print(json.dumps({"passed": False, "reason": str(error)[:200]}))
        raise SystemExit(1)
