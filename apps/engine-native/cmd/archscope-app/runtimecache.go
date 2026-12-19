package main

import "net/http"

// Binding responses contain changing analysis data, including captured bodies.
// They are RPC results, not reusable desktop assets. Keep browser HTTP caches
// out of their lifetime; renderer/workspace ownership remains unchanged.
func desktopRuntimeCachePolicy(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/wails/runtime" {
			w.Header().Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(w, r)
	})
}
