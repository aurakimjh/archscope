package main

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type CaptureService struct{ launchOptions struct{ Descriptor string } }

func TestNativeTraceScopeAndAppend(t *testing.T) {
	base := t.TempDir()
	profile := filepath.Join(base, "owned")
	if err := os.Mkdir(profile, 0700); err != nil {
		t.Fatal(err)
	}
	descriptor := filepath.Join(profile, "controller.json")
	line := `{"schemaVersion":1,"runId":"unit","sequence":1,"entry":{"kind":"draft","note":"한글😀"}}`
	for i := 0; i < 2; i++ {
		n, err := appendT613Trace(descriptor, line, base, 4096)
		if err != nil || n != len([]byte(line))+1 {
			t.Fatalf("append: %d %v", n, err)
		}
	}
	file := filepath.Join(profile, ".private-native-trace.jsonl")
	before, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(before, []byte(line+"\n"+line+"\n")) {
		t.Fatal("UTF8 append changed bytes")
	}
	for _, bad := range []string{"{", "null", "{}", `{"schemaVersion":2,"runId":"unit","sequence":1,"entry":{}}`} {
		if _, err := appendT613Trace(descriptor, bad, base, 4096); err == nil {
			t.Fatalf("accepted %s", bad)
		}
	}
	if _, err := appendT613Trace("", line, base, 4096); err == nil {
		t.Fatal("missing owned descriptor accepted")
	}
	large := strings.Replace(line, "한글😀", strings.Repeat("x", 16385), 1)
	if _, err := appendT613Trace(descriptor, large, base, 4096); err == nil {
		t.Fatal("oversized record accepted")
	}
	if _, err := appendT613Trace(descriptor, line, base, int64(len(before))); err == nil {
		t.Fatal("log limit was not enforced")
	}
	outside := t.TempDir()
	if _, err := appendT613Trace(filepath.Join(outside, "controller.json"), line, base, 4096); err == nil {
		t.Fatal("foreign root accepted")
	}
	if _, err := os.Stat(filepath.Join(outside, ".private-native-trace.jsonl")); !os.IsNotExist(err) {
		t.Fatal("foreign profile changed")
	}
	after, err := os.ReadFile(file)
	if err != nil || !bytes.Equal(before, after) {
		t.Fatal("refused records changed existing log")
	}
}
