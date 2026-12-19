package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
)

func TestRuntimeASCIIJSONPreservesCompleteValuesAndNumberText(t *testing.T) {
	input := `{"result":{"body":"` + strings.Repeat("synthetic-body-", 65536) + `한글é😀\u0000\ud800","unknown":{"日本語":[-0,9007199254740993,1.20e+03,null,true]},"comment":"메모리 note"},"selectedId":"행-0"}`
	for _, status := range []int{200, 422} {
		recorder := httptest.NewRecorder()
		handler := desktopRuntimeJSONRepresentation(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != "POST" || r.Header.Get("X-Wails-Client-Id") != "unchanged" {
				t.Fatal("request changed")
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			w.Header().Set("Content-Length", "obsolete")
			w.WriteHeader(status)
			n, err := io.WriteString(w, input)
			if n != len(input) || err != nil {
				t.Fatal(n, err)
			}
		}))
		r := httptest.NewRequest("POST", "/wails/runtime", nil)
		r.Header.Set("X-Wails-Client-Id", "unchanged")
		handler.ServeHTTP(recorder, r)
		output := recorder.Body.Bytes()
		if recorder.Code != status || recorder.Header().Get("Content-Length") != "" || bytes.IndexFunc(output, func(r rune) bool { return r > 127 }) != -1 {
			t.Fatal("non-ASCII, stale length or status")
		}
		decode := func(b []byte) any {
			d := json.NewDecoder(bytes.NewReader(b))
			d.UseNumber()
			var v any
			if err := d.Decode(&v); err != nil {
				t.Fatal(err)
			}
			return v
		}
		if !reflect.DeepEqual(decode([]byte(input)), decode(output)) {
			t.Fatal("values changed")
		}
		if !bytes.Contains(output, []byte(`[-0,9007199254740993,1.20e+03,null,true]`)) || !bytes.Contains(output, []byte(`\ud800`)) {
			t.Fatal("opaque numeric/escape text changed")
		}
	}
}

func TestRuntimeASCIIJSONAcrossEveryUTF8Boundary(t *testing.T) {
	input := []byte(`{"한국어":"é😀中", "x":"\uD800"}`)
	var want bytes.Buffer
	json.Compact(&want, input)
	for split := 0; split <= len(input); split++ {
		r := httptest.NewRecorder()
		r.Header().Set("Content-Type", "application/json")
		w := &asciiRuntimeJSONWriter{ResponseWriter: r}
		for _, p := range [][]byte{input[:split], input[split:]} {
			if n, e := w.Write(p); n != len(p) || e != nil {
				t.Fatal(split, n, e)
			}
		}
		if err := w.finish(); err != nil {
			t.Fatal(err)
		}
		var a, b any
		if json.Unmarshal(input, &a) != nil || json.Unmarshal(r.Body.Bytes(), &b) != nil || !reflect.DeepEqual(a, b) {
			t.Fatal("split changes values", split)
		}
	}
}

func TestRuntimeASCIIJSONLeavesAssetsNonJSONAndInvalidBytesAlone(t *testing.T) {
	for _, spec := range []struct{ path, ct, encoding string }{{"/assets/a.js", "application/json", ""}, {"/wails/runtime", "text/plain", ""}, {"/wails/runtime", "application/json", "gzip"}} {
		r := httptest.NewRecorder()
		input := []byte("그대로\xff")
		desktopRuntimeJSONRepresentation(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", spec.ct)
			w.Header().Set("Content-Encoding", spec.encoding)
			_, _ = w.Write(input)
		})).ServeHTTP(r, httptest.NewRequest("POST", spec.path, nil))
		if !bytes.Equal(r.Body.Bytes(), input) {
			t.Fatal("non-target changed", spec)
		}
	}
	input := []byte{'"', 0xff, 0xf0, 0x9f}
	r := httptest.NewRecorder()
	desktopRuntimeJSONRepresentation(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		for _, b := range input {
			_, _ = w.Write([]byte{b})
		}
	})).ServeHTTP(r, httptest.NewRequest("POST", "/wails/runtime", nil))
	if !bytes.Equal(r.Body.Bytes(), input) {
		t.Fatal("invalid UTF-8 dropped")
	}
}

type runtimeFailWriter struct {
	header http.Header
	err    error
}

func (w *runtimeFailWriter) Header() http.Header         { return w.header }
func (w *runtimeFailWriter) WriteHeader(int)             {}
func (w *runtimeFailWriter) Write(p []byte) (int, error) { return 0, w.err }
func TestRuntimeASCIIJSONPropagatesWriteFailure(t *testing.T) {
	for _, expected := range []error{io.ErrClosedPipe, nil} {
		w := &asciiRuntimeJSONWriter{ResponseWriter: &runtimeFailWriter{header: http.Header{"Content-Type": []string{"application/json"}}, err: expected}}
		_, _ = w.Write([]byte(`"한글"`))
		err := w.finish()
		if expected == nil {
			expected = io.ErrShortWrite
		}
		if !errors.Is(err, expected) {
			t.Fatal(err)
		}
	}
}

func TestRuntimeASCIIJSONDoesNotAmplifyUnicodeHeavyBodies(t *testing.T) {
	for _, input := range []string{`{"body":"` + strings.Repeat("한국어😀", 10000) + `"}`, `{"ascii":"unchanged"}`, `{"latin1":"` + strings.Repeat("x", 1000) + `é"}`, string([]byte{'"', 0xff, '"'})} {
		if !bytes.Equal(economicalASCIIJSON([]byte(input)), []byte(input)) {
			t.Fatal("unhelpful transformation")
		}
	}
}
