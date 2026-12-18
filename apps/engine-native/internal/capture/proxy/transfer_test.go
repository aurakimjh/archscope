package proxy

import (
	"bufio"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture/dumppolicy"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/models"
)

func transferProxy(t *testing.T, handler http.Handler, secure bool) (*http.Client, string, <-chan models.CaptureTransaction) {
	t.Helper()
	origin := httptest.NewUnstartedServer(handler)
	if secure {
		origin.StartTLS()
	} else {
		origin.Start()
	}
	t.Cleanup(origin.Close)
	authority, err := NewAuthority(time.Now())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(authority.Close)
	upstreamRoots := x509.NewCertPool()
	if secure {
		upstreamRoots.AddCert(origin.Certificate())
	}
	withDumpPolicy(t, dumppolicy.Result{State: dumppolicy.StateVerified})
	server, err := New(Config{Authority: authority, UpstreamRoots: upstreamRoots, CaptureBodies: true})
	if err != nil {
		t.Fatal(err)
	}
	transactions := make(chan models.CaptureTransaction, 16)
	address, err := server.Start(context.Background(), capture.Config{}, func(tx models.CaptureTransaction) error { transactions <- tx; return nil })
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { stopServer(t, server) })
	roots := x509.NewCertPool()
	cert, err := x509.ParseCertificate(authority.CertificateDER())
	if err != nil {
		t.Fatal(err)
	}
	roots.AddCert(cert)
	transport := &http.Transport{Proxy: http.ProxyURL(proxyURL(address)), TLSClientConfig: &tls.Config{RootCAs: roots, MinVersion: tls.VersionTLS12}}
	t.Cleanup(transport.CloseIdleConnections)
	return &http.Client{Transport: transport, Timeout: 5 * time.Second}, origin.URL, transactions
}

func TestTransferStreamArrivesBeforeOriginCompletes(t *testing.T) {
	for _, secure := range []bool{false, true} {
		t.Run(fmt.Sprintf("tls=%v", secure), func(t *testing.T) {
			release := make(chan struct{})
			defer close(release)
			client, target, captured := transferProxy(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "text/event-stream")
				io.WriteString(w, "data: 첫 청크\n\n")
				w.(http.Flusher).Flush()
				select {
				case <-release:
				case <-r.Context().Done():
					return
				}
				io.WriteString(w, "data: 마지막 청크\n\n")
			}), secure)
			first := make(chan error, 1)
			finished := make(chan error, 1)
			go func() {
				response, err := client.Get(target + "/events")
				if err != nil {
					first <- err
					return
				}
				defer response.Body.Close()
				reader := bufio.NewReader(response.Body)
				line, err := reader.ReadString('\n')
				if err == nil && line != "data: 첫 청크\n" {
					err = fmt.Errorf("unexpected first event %q", line)
				}
				first <- err
				_, err = io.ReadAll(reader)
				finished <- err
			}()
			select {
			case err := <-first:
				if err != nil {
					t.Fatal(err)
				}
			case <-time.After(1500 * time.Millisecond):
				t.Fatal("first stream event buffered until origin completion")
			}
			release <- struct{}{}
			if err := <-finished; err != nil {
				t.Fatal(err)
			}
			tx := awaitTransaction(t, captured)
			if tx.State != models.TxComplete || tx.Response.BodyPreview != "data: 첫 청크\n\ndata: 마지막 청크\n\n" {
				t.Fatalf("stream capture incomplete: %+v", tx.Response)
			}
		})
	}
}

func TestTransferChunkedUploadAndDownload(t *testing.T) {
	for _, secure := range []bool{false, true} {
		t.Run(fmt.Sprintf("tls=%v", secure), func(t *testing.T) {
			payload := "청크 업로드\x00" + strings.Repeat("upload", 800)
			client, target, captured := transferProxy(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				body, err := io.ReadAll(r.Body)
				if err != nil || string(body) != payload || r.Trailer.Get("X-Upload-Final") != "finished" {
					http.Error(w, "upload mismatch", 400)
					return
				}
				w.Header().Set("Trailer", "X-Download-Final")
				w.Header().Set("Content-Type", "text/plain; charset=utf-8")
				for _, part := range []string{"다운로드 첫 부분|", "중간|", "끝"} {
					io.WriteString(w, part)
					w.(http.Flusher).Flush()
				}
				w.Header().Set("X-Download-Final", "finished")
			}), secure)
			reader, writer := io.Pipe()
			req, _ := http.NewRequest("POST", target+"/chunked", reader)
			req.Trailer = http.Header{"X-Upload-Final": []string{"finished"}}
			req.Header.Set("Content-Type", "text/plain; charset=utf-8")
			go func() {
				defer writer.Close()
				for start := 0; start < len(payload); start += 17 {
					end := start + 17
					if end > len(payload) {
						end = len(payload)
					}
					if _, err := io.WriteString(writer, payload[start:end]); err != nil {
						return
					}
				}
			}()
			response, err := client.Do(req)
			if err != nil {
				t.Fatal(err)
			}
			body, err := io.ReadAll(response.Body)
			response.Body.Close()
			if err != nil {
				t.Fatal(err)
			}
			if response.StatusCode != 200 || string(body) != "다운로드 첫 부분|중간|끝" || response.Trailer.Get("X-Download-Final") != "finished" {
				t.Fatalf("response/trailer mismatch: %d %q %v", response.StatusCode, body, response.Trailer)
			}
			tx := awaitTransaction(t, captured)
			if tx.Request.BodyPreview != payload || tx.Response.BodyPreview != string(body) || tx.Request.BodySize != int64(len(payload)) || tx.Response.BodySize != int64(len(body)) {
				t.Fatal("dechunked capture bytes differ")
			}
		})
	}
}

func TestTransferMultipartBinaryUploadAndAttachment(t *testing.T) {
	for _, secure := range []bool{false, true} {
		t.Run(fmt.Sprintf("tls=%v", secure), func(t *testing.T) {
			file := bytes.Repeat([]byte{0, 0xff, 0x80, 10, 13, 42}, 1000)
			var upload bytes.Buffer
			form := multipart.NewWriter(&upload)
			part, err := form.CreateFormFile("file", "synthetic.bin")
			if err != nil {
				t.Fatal(err)
			}
			part.Write(file)
			form.WriteField("note", "업로드 확인")
			form.Close()
			client, target, captured := transferProxy(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if err := r.ParseMultipartForm(1 << 20); err != nil {
					http.Error(w, "parse", 400)
					return
				}
				defer r.MultipartForm.RemoveAll()
				f, _, err := r.FormFile("file")
				if err != nil {
					http.Error(w, "file", 400)
					return
				}
				defer f.Close()
				got, _ := io.ReadAll(f)
				if sha256.Sum256(got) != sha256.Sum256(file) || r.FormValue("note") != "업로드 확인" {
					http.Error(w, "hash", 400)
					return
				}
				w.Header().Set("Content-Type", "application/octet-stream")
				w.Header().Set("Content-Disposition", `attachment; filename="synthetic.bin"`)
				w.Write(file)
			}), secure)
			response, err := client.Post(target+"/file", form.FormDataContentType(), bytes.NewReader(upload.Bytes()))
			if err != nil {
				t.Fatal(err)
			}
			got, err := io.ReadAll(response.Body)
			response.Body.Close()
			if err != nil || response.StatusCode != 200 || sha256.Sum256(got) != sha256.Sum256(file) {
				t.Fatal("file transfer hash mismatch", err)
			}
			tx := awaitTransaction(t, captured)
			if tx.Request.BodySize != int64(upload.Len()) || tx.Response.BodySize != int64(len(file)) || tx.Request.BodyStorage != "binary" || tx.Response.BodyStorage != "binary" {
				t.Fatalf("binary capture accounting mismatch: %+v", tx)
			}
		})
	}
}

func TestTransferChunkedGzipAndBodyLimit(t *testing.T) {
	for _, secure := range []bool{false, true} {
		for _, compressed := range []bool{false, true} {
			t.Run(fmt.Sprintf("tls=%v/gzip=%v", secure, compressed), func(t *testing.T) {
				payload := []byte(strings.Repeat("bounded-download|", 20000))
				wire := payload
				if compressed {
					var packed bytes.Buffer
					encoder := gzip.NewWriter(&packed)
					encoder.Write(payload)
					encoder.Close()
					wire = packed.Bytes()
				}
				client, target, captured := transferProxy(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
					w.Header().Set("Content-Type", "text/plain")
					if compressed {
						w.Header().Set("Content-Encoding", "gzip")
					}
					for offset := 0; offset < len(wire); offset += 37 {
						end := offset + 37
						if end > len(wire) {
							end = len(wire)
						}
						w.Write(wire[offset:end])
						w.(http.Flusher).Flush()
					}
				}), secure)
				req, _ := http.NewRequest("GET", target+"/large", nil)
				req.Header.Set("Accept-Encoding", "gzip") // prevent automatic client decompression
				response, err := client.Do(req)
				if err != nil {
					t.Fatal(err)
				}
				got, err := io.ReadAll(response.Body)
				response.Body.Close()
				if err != nil || !bytes.Equal(got, wire) {
					t.Fatal("download was truncated or re-encoded", err)
				}
				tx := awaitTransaction(t, captured)
				if tx.State != models.TxComplete || tx.Response.BodyStorage != "truncated" || tx.Response.BodyPreview != string(payload[:DefaultMaxBodyBytes]) || tx.Response.TransferSize != int64(len(wire)) {
					t.Fatal("bounded captured prefix or wire byte count differs")
				}
			})
		}
	}
}

func TestTransferInterruptedBodyIsNeverComplete(t *testing.T) {
	for _, secure := range []bool{false, true} {
		t.Run(fmt.Sprintf("tls=%v", secure), func(t *testing.T) {
			client, target, captured := transferProxy(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				connection, buffered, err := w.(http.Hijacker).Hijack()
				if err != nil {
					return
				}
				defer connection.Close()
				buffered.WriteString("HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nTransfer-Encoding: chunked\r\n\r\n8\r\npartial!\r\n")
				buffered.Flush() // close without the terminating chunk
			}), secure)
			response, err := client.Get(target + "/interrupted")
			if err != nil {
				t.Fatal(err)
			}
			_, readErr := io.ReadAll(response.Body)
			response.Body.Close()
			tx := awaitTransaction(t, captured)
			if readErr == nil || tx.State == models.TxComplete || tx.Response.BodyStorage != "truncated" {
				t.Fatalf("interrupted response claimed complete: read=%v state=%s storage=%s", readErr, tx.State, tx.Response.BodyStorage)
			}
		})
	}
}
