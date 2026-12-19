package main

import (
	"bytes"
	"io"
	"log"
	"net/http"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

// Observed WebView2 replies retain native backing strings. One non-Latin-1
// character can widen the entire large JSON reply. JSON Unicode escapes keep
// the wire text ASCII while JSON.parse restores every original string value.
// This changes representation only: no body, row, history or metadata is lost.
func desktopRuntimeJSONRepresentation(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/wails/runtime" {
			next.ServeHTTP(w, r)
			return
		}
		writer := &asciiRuntimeJSONWriter{ResponseWriter: w}
		next.ServeHTTP(writer, r)
		if err := writer.finish(); err != nil {
			log.Printf("desktop runtime JSON response write failed: %v", err)
		}
	})
}

type asciiRuntimeJSONWriter struct {
	http.ResponseWriter
	started bool
	json    bool
	status  int
	body    bytes.Buffer
}

func (w *asciiRuntimeJSONWriter) WriteHeader(status int) {
	if w.started {
		return
	}
	w.started = true
	contentType := strings.TrimSpace(strings.SplitN(w.Header().Get("Content-Type"), ";", 2)[0])
	w.json = strings.EqualFold(contentType, "application/json") && w.Header().Get("Content-Encoding") == ""
	w.status = status
	if !w.json {
		w.ResponseWriter.WriteHeader(status)
	}
}

func (w *asciiRuntimeJSONWriter) Write(p []byte) (int, error) {
	if !w.started {
		w.WriteHeader(http.StatusOK)
	}
	if !w.json {
		return w.ResponseWriter.Write(p)
	}
	return w.body.Write(p)
}

func (w *asciiRuntimeJSONWriter) finish() error {
	if !w.json {
		return nil
	}
	p := w.body.Bytes()
	output := economicalASCIIJSON(p)
	if len(output) != len(p) {
		w.Header().Del("Content-Length")
	}
	w.ResponseWriter.WriteHeader(w.status)
	n, err := w.ResponseWriter.Write(output)
	if err == nil && n != len(output) {
		err = io.ErrShortWrite
	}
	return err
}

// Windows' Wails response writer already buffers the complete reply. Choose
// after all writes so UTF-8 boundaries are safe and Unicode-heavy bodies never
// grow to a larger native text representation merely to get ASCII storage.
func economicalASCIIJSON(p []byte) []byte {
	if !utf8.Valid(p) {
		return p
	}
	var escaped, wide uint64
	needsWide := false
	for _, r := range string(p) {
		if r < utf8.RuneSelf {
			escaped++
			wide += 2
		} else if r <= 0xffff {
			needsWide = needsWide || r > 255
			escaped += 6
			wide += 2
		} else {
			needsWide = true
			escaped += 12
			wide += 4
		}
	}
	if !needsWide || escaped >= wide || escaped > uint64(^uint(0)>>1) {
		return p
	}
	var out bytes.Buffer
	out.Grow(int(escaped))
	for len(p) != 0 {
		// Copy ASCII runs without changing JSON syntax, escapes or number text.
		end := 0
		for end < len(p) && p[end] < utf8.RuneSelf {
			end++
		}
		out.Write(p[:end])
		p = p[end:]
		if len(p) == 0 {
			break
		}
		r, size := utf8.DecodeRune(p)
		if r <= 0xffff {
			writeJSONCodeUnit(&out, uint16(r))
		} else {
			hi, lo := utf16.EncodeRune(r)
			writeJSONCodeUnit(&out, uint16(hi))
			writeJSONCodeUnit(&out, uint16(lo))
		}
		p = p[size:]
	}
	return out.Bytes()
}

func writeJSONCodeUnit(out *bytes.Buffer, value uint16) {
	const hex = "0123456789abcdef"
	out.Write([]byte{'\\', 'u', hex[value>>12], hex[value>>8&15], hex[value>>4&15], hex[value&15]})
}
