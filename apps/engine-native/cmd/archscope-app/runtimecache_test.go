package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDesktopRuntimeCachePolicyPreservesBindingExchange(t *testing.T) {
	for _, status := range []int{http.StatusOK, http.StatusUnprocessableEntity} {
		t.Run(http.StatusText(status), func(t *testing.T) {
			requestBody := `{"method":0,"args":{"path":"synthetic.httpsession"}}`
			responseBody := `{"result":{"request":{"bodyPreview":"` + strings.Repeat("x", 256*1024) + `"},"response":{"bodyPreview":"preserved"}}}`
			calls := 0
			handler := desktopRuntimeCachePolicy(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				calls++
				body, err := io.ReadAll(r.Body)
				if err != nil || string(body) != requestBody || r.Method != http.MethodPost || r.URL.RawQuery != "window=1" || r.Header.Get("X-Wails-Client-ID") != "synthetic-client" {
					t.Fatal("binding request changed")
				}
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(status)
				_, _ = io.WriteString(w, responseBody)
			}))
			request := httptest.NewRequest(http.MethodPost, "/wails/runtime?window=1", strings.NewReader(requestBody))
			request.Header.Set("X-Wails-Client-ID", "synthetic-client")
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, request)
			if calls != 1 || recorder.Code != status || recorder.Body.String() != responseBody || recorder.Header().Get("Content-Type") != "application/json" || recorder.Header().Get("Cache-Control") != "no-store" {
				t.Fatal("binding response changed or remains cacheable")
			}
		})
	}
}

func TestDesktopRuntimeCachePolicyLeavesAssetCachingAlone(t *testing.T) {
	for _, path := range []string{"/assets/app.js", "/wails/runtime.js", "/offline-assets/font.woff2"} {
		recorder := httptest.NewRecorder()
		handler := desktopRuntimeCachePolicy(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			if w.Header().Get("Cache-Control") != "" {
				t.Fatal("asset received RPC cache policy")
			}
			w.Header().Set("Cache-Control", "public, max-age=3600")
			_, _ = io.WriteString(w, "asset")
		}))
		handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
		if recorder.Body.String() != "asset" || recorder.Header().Get("Cache-Control") != "public, max-age=3600" {
			t.Fatal("asset response changed")
		}
	}
}
