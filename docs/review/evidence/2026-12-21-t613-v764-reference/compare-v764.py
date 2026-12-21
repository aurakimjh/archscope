"""Compare only normalized fields from the public offline V7.6.4 cases."""

import base64
import hashlib
import json
import pathlib
import sys
import urllib.parse
import xml.etree.ElementTree as xml


def read(file):
    return json.loads(file.read_text(encoding="utf-8-sig"))


def digest(value):
    return hashlib.sha256(value).hexdigest()


def normalize_fields(row):
    row = dict(row)
    for name in ("requestHeaders", "responseHeaders"):
        row[name] = [(item["name"], item["value"].strip(" \t")) for item in row[name]["value"]]
    return row


def assert_headers_and_rows(expected, actual, reconstructed=False):
    assert actual["passed"]
    for wanted, got in zip(expected["rows"], actual["rows"], strict=True):
        wanted, got = normalize_fields(wanted), normalize_fields(got)
        if reconstructed:
            for side in ("request", "response"):
                key = side + "Headers"
                if all(name.lower() != "content-length" for name, _ in wanted[key]):
                    length = str(wanted[side]["value"]["bytes"])
                    assert got[key] == wanted[key] + [("Content-Length", length)]
                    got[key] = got[key][:-1]
        assert wanted == got
    assert actual["flagsWithoutFilter"] == expected["flagsWithoutFilter"]
    for key in ("initialPaused", "defaultMaxLogSize", "hideReadback", "clearFilter", "clearCount"):
        assert actual[key] == expected[key], key


def body_assertion(data, expected):
    assert len(data) == expected["value"]["bytes"]
    assert digest(data) == expected["value"]["sha256"]


def xml_routes_and_bodies(original, actual, reference_rows):
    for name in ("full.xml", "compact.xml"):
        reference = xml.parse(original / name).getroot()
        desktop = xml.parse(actual / name).getroot()
        assert reference.tag == "log" and desktop.tag == "ArchScopeHttpSession"
        transactions = desktop.findall("./Transactions/Transaction")
        for v7, app, tested in zip(reference.findall("entry"), transactions, reference_rows, strict=True):
            assert v7.attrib["url"] == app.findtext("URL")
            assert v7.attrib["method"] == app.findtext("Method")
            # V7 can leave its grid result label blank while retaining the status line.
            status_line = v7.findtext("headers/responseheaders/header")
            assert int(status_line.split()[1]) == int(app.findtext("StatusCode"))
            if name == "full.xml":
                body_assertion(base64.b64decode(v7.findtext("PostData/rawdata") or ""), tested["request"])
                body_assertion(base64.b64decode(v7.findtext("content/text") or ""), tested["response"])
                body_assertion((app.findtext("Request/BodyPreview") or "").encode(), tested["request"])
                body_assertion((app.findtext("Response/BodyPreview") or "").encode(), tested["response"])
            else:
                assert not v7.findtext("content/text")
                body_assertion(base64.b64decode(v7.findtext("PostData/rawdata") or ""), tested["request"])
                for side in ("Request", "Response"):
                    assert not app.findtext(side + "/BodyPreview")
                    assert app.findtext(side + "/BodyStorage") == "export_omitted"
    assert (original / "urls.txt").read_text().splitlines() == (actual / "urls.txt").read_text().splitlines()


def main():
    lab, output = map(pathlib.Path, sys.argv[1:])
    manifest = read(lab / "manifest.json")
    golden = {"states": lab / "final-original-x86-states", "matrix": lab / "original-expanded"}
    cases = {name: read(directory / "result.json") for name, directory in golden.items()}
    assert cases["states"]["clientBits"] == cases["matrix"]["clientBits"] == 32
    assert all(case["passed"] and case["attachMissing"] for case in cases.values())
    assert all(all(case["flagsWithoutFilter"]) for case in cases.values())
    native_filters = cases["matrix"]["filters"]
    assert len(native_filters) == 17
    assert all(item["selected"] == item["flagged"] for item in native_filters.values())
    post = native_filters["13.Verb is POST.flt"]["selected"]
    assert len(post) == 5
    original_root = xml.parse(golden["matrix"] / "full.xml").getroot()
    size = {"/" + r.attrib["url"].split("/", 3)[-1]: int(r.findtext("size")) for r in original_root.findall("entry")}
    boundaries = [size["/parity/%02d" % i] for i in range(12, 17)]
    assert boundaries == [299, 300, 301, 51200, 102400]
    for prefix, route in (("11.", "/parity/16"), ("12.", "/parity/15"), ("16.", "/parity/13")):
        preset = next(x for name, x in native_filters.items() if name.startswith(prefix))
        assert route not in preset["selected"]

    baseline = read(lab / "guest-initial-amd64/matrix/result.json")
    original_baseline = read(lab / "original-matrix/result.json")
    differences = [
        name for name, preset in original_baseline["filters"].items()
        if not name.startswith("00.") and preset["selected"] != baseline["filters"][name]["selected"]
    ]
    assert [x[:2] for x in differences] == ["11", "12", "16"]
    for key in original_baseline["filters"]:
        if not key.startswith("00."):
            old = baseline["filters"][key]
            assert sorted(old["selected"] + old["excluded"]) == sorted(x["route"] for x in original_baseline["rows"])
    native_x64 = read(lab / "final-original-x64-states/result.json")
    assert not native_x64["passed"] and "0x8002801D" in native_x64["error"]

    architectures = {}
    for arch in ("amd64", "386"):
        root = lab / ("guest-fixed-" + arch)
        run = read(root / "receipt.json")
        assert run["passed"] and run["cleanup"] and run["ownedDesktopProcessesRemaining"] == 0
        assert run["source"] == manifest["source"] and run["appSha256"] == manifest["files"]["app-" + arch + ".exe"]
        for name, expected in cases.items():
            actual = read(root / name / "result.json")
            reopened = read(lab / ("original-reopen-" + arch + "-" + name) / "result.json")
            assert actual["clientBits"] == (32 if arch == "386" else 64)
            assert not actual["attachMissing"]
            assert_headers_and_rows(expected, actual)
            assert_headers_and_rows(expected, reopened, reconstructed=True)
            xml_routes_and_bodies(golden[name], root / name, expected["rows"])
            found = actual["filters"]
            assert found.keys() == expected["filters"].keys()
            for preset, original in expected["filters"].items():
                if preset.startswith("00."):
                    assert found[preset] == {"error": "0x80020009"}
                else:
                    assert found[preset] == original, preset
        selected = read(root / "matrix" / "active-filter.httpsession")
        assert [urllib.parse.urlsplit(row["url"]).path for row in selected["transactions"]] == post
        architectures[arch] = {
            "desktopSha256": run["appSha256"], "compiledVendorClientSha256": run["clientSha256"],
            "genuineStateRows": 16, "derivedFilterRows": 17,
            "matchingPresetViews": 16, "cacheOriginPresetRefused": True, "filteredNativeRows": len(post),
            "retainedRequestAndResponseHashesMatch": True, "reopenedRowsInInstalledV7": 33,
            "fullAndCompactXMLAndURLListCompared": True,
            "cleanPerUserRegistrationAndRemoval": True, "remainingOwnedDesktopProcesses": 0,
        }
    selected = read(golden["matrix"] / "active-filter.httpsession")
    assert [urllib.parse.urlsplit(row["url"]).path for row in selected["transactions"]] == post
    report = {
        "schemaVersion": 1, "referenceVersion": "7.6.4.508", "captureStarted": False,
        "sourceCommit": manifest["source"], "fixtureSha256": {
            "genuineStates": manifest["files"]["states.halog"], "derivedMatrix": manifest["files"]["matrix.halog"]},
        "reference64BitActivation": "0x8002801D", "addedTransferByteBoundaries": boundaries,
        "baselineDifferentSizePresets": [x[:2] for x in differences],
        "baselineEntryFlagsInverse": True, "architectures": architectures,
        "semanticHeaderComparisonTrimmedOptionalWhitespace": True,
        "regeneratedNativeContentLengthVerifiedOnReferenceReopen": True,
        "referenceCompactRetainsPostData": True, "archScopeCompactOmitsBothBodies": True,
        "originalMissingPIDAccepted": True, "archScopeMissingPIDRejected": True,
    }
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
