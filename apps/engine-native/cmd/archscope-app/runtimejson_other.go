//go:build !windows

package main

import "net/http"

func desktopRuntimeJSONRepresentation(next http.Handler) http.Handler { return next }
