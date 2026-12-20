//go:build t613_trace

package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

var t613TraceMutex sync.Mutex

// Diagnostic-only receiver: no path is accepted from JavaScript.
func (s *CaptureService) RecordT613Trace(value string) (int, error) {
	return appendT613Trace(s.launchOptions.Descriptor, value, "C:/workspace/archscope/.tmp/t613-pointer-route-20261220", 4*1024*1024)
}

func appendT613Trace(descriptor, value, allowed string, limit int64) (int, error) {
	if descriptor == "" || len(value) > 16384 || !json.Valid([]byte(value)) {
		return 0, errors.New("invalid diagnostic record")
	}
	var packet struct {
		SchemaVersion int             `json:"schemaVersion"`
		RunID         string          `json:"runId"`
		Sequence      int             `json:"sequence"`
		Entry         json.RawMessage `json:"entry"`
	}
	if json.Unmarshal([]byte(value), &packet) != nil || packet.SchemaVersion != 1 || packet.RunID == "" || packet.Sequence < 1 || len(packet.Entry) == 0 {
		return 0, errors.New("invalid diagnostic envelope")
	}
	base, err := filepath.EvalSymlinks(allowed)
	if err != nil {
		return 0, err
	}
	root, err := filepath.EvalSymlinks(filepath.Dir(descriptor))
	if err != nil {
		return 0, err
	}
	rel, err := filepath.Rel(base, root)
	if err != nil || rel == "." || rel == ".." || filepath.IsAbs(rel) || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return 0, errors.New("diagnostic profile is outside the owned task root")
	}
	var compact bytes.Buffer
	if err := json.Compact(&compact, []byte(value)); err != nil {
		return 0, err
	}
	line := append(compact.Bytes(), '\n')
	t613TraceMutex.Lock()
	defer t613TraceMutex.Unlock()
	f, err := os.OpenFile(filepath.Join(root, ".private-native-trace.jsonl"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return 0, err
	}
	defer f.Close()
	stat, err := f.Stat()
	if err != nil {
		return 0, err
	}
	if !stat.Mode().IsRegular() || stat.Size()+int64(len(line)) > limit {
		return 0, errors.New("diagnostic log limit reached")
	}
	n, err := f.Write(line)
	if err != nil {
		return n, err
	}
	if n != len(line) {
		return n, errors.New("short diagnostic write")
	}
	return n, f.Sync()
}
