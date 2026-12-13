# Ollama 0.40.22 Apple Silicon capture qualification

Collector 1.1.0 and the metric-history importer now accept Ollama 0.40.22.
The loader retains the observed engine version in source and series identity.
The 0.40.22 qualification is scoped to Apple Silicon with the observed GGUF
llama.cpp path. The pinned server implementations in both versions report
model identity and scheduler memory estimates through the same response fields.
See the [0.40.16 handler](https://github.com/ollama/ollama/blob/v0.40.16/server/routes.go)
and the [0.40.22 handler](https://github.com/ollama/ollama/blob/v0.40.22/server/routes.go).

The local binary ran once on the normal loopback endpoint for the empty
capture, and separately with an isolated model directory on another loopback
port. A cached GGUF `gemma:2b` model was loaded with context 512 without text
generation or download. Direct `/api/ps` readback matched the capture's name,
digest, size, size_vram, context length and quantization. The test also checked
that an unmatched selector excluded the loaded model and preserved only its
count. The isolated model was unloaded and the empty state was captured again.

All four captures passed ordinary CLI inspect, normalize, import and saved
result query without unverified-version options. The query returned 51
selected values that matched the source fields exactly. Paired OS readback
reported zero swap and raw pressure code 1. See the [qualification receipt](local.json).

The regression tests accept both versions with collector 1.1.0 and retain
strict rejection for the legacy collector combined with 0.40.22. `go test`
passed for the metric-history parser and analyzer, catalog, distribution and
CLI. The offline documentation mirror check also passed. This resolves the
observed version gate for T-662. Its natural swap or elevated-pressure
qualification remains open.
