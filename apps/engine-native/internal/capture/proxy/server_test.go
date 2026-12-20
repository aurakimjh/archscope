package proxy

import (
	"bufio"
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture/dumppolicy"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/models"
)

type fixedProcessResolver struct {
	process *models.ProcessInstance
	calls   atomic.Int32
}

func (r *fixedProcessResolver) Resolve(net.Addr, net.Addr) (*models.ProcessInstance, error) {
	r.calls.Add(1)
	return r.process, nil
}

// withDumpPolicy pins this package's preflight for one test. It is deliberately
// test-local: production code has no way to substitute the check.
func withDumpPolicy(t *testing.T, result dumppolicy.Result) {
	t.Helper()
	previous := dumpPolicyCurrent
	dumpPolicyCurrent = func() dumppolicy.Result { return result }
	t.Cleanup(func() { dumpPolicyCurrent = previous })
}

func TestNewRejectsBodyCaptureUntilSEC10PreflightPasses(t *testing.T) {
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()

	// Pinned rather than inherited: on a Windows runner with no LocalDumps
	// policy the real preflight verifies, and this test would silently stop
	// covering the rejection it names.
	withDumpPolicy(t, dumppolicy.Result{
		State:  dumppolicy.StateUnavailable,
		Reason: dumppolicy.ReasonLocalDumpsCollecting,
	})

	_, err = New(Config{Authority: authority, CaptureBodies: true})
	if !errors.Is(err, capture.ErrBodyCapturePreflightPending) {
		t.Fatalf("New error=%v, want ErrBodyCapturePreflightPending", err)
	}
}

// The proxy must reject a body-enabled construction on its own, without the
// session manager having checked anything. This is the property that keeps a
// stale or custom caller from reaching plaintext retention.
func TestNewRunsItsOwnPreflightRatherThanTrustingTheCaller(t *testing.T) {
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()

	called := false
	previous := dumpPolicyCurrent
	dumpPolicyCurrent = func() dumppolicy.Result {
		called = true
		return dumppolicy.Result{State: dumppolicy.StateUnavailable, Reason: dumppolicy.ReasonPolicyUnreadable}
	}
	t.Cleanup(func() { dumpPolicyCurrent = previous })

	if _, err := New(Config{Authority: authority, CaptureBodies: true}); !errors.Is(err, capture.ErrBodyCapturePreflightPending) {
		t.Fatalf("New error=%v, want ErrBodyCapturePreflightPending", err)
	}
	if !called {
		t.Fatal("New did not run the preflight; it accepted the caller's request without checking")
	}
}

// A verified preflight must let construction through, otherwise the gate is
// indistinguishable from code that always refuses and the tier could never be
// activated.
func TestNewAcceptsBodyCaptureOnVerifiedPreflight(t *testing.T) {
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()

	withDumpPolicy(t, dumppolicy.Result{State: dumppolicy.StateVerified})

	server, err := New(Config{Authority: authority, CaptureBodies: true})
	if err != nil {
		t.Fatalf("New with a verified preflight failed: %v", err)
	}
	if server == nil {
		t.Fatal("New returned no server on a verified preflight")
	}
}

func TestPlainHTTPReusesUpstreamOnlyWithinClientConnection(t *testing.T) {
	var opened, closed atomic.Int32
	origin := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(w, "ok")
	}))
	origin.Config.ConnState = func(_ net.Conn, state http.ConnState) {
		if state == http.StateNew {
			opened.Add(1)
		}
		if state == http.StateClosed {
			closed.Add(1)
		}
	}
	origin.Start()
	defer origin.Close()
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()
	server, err := New(Config{Authority: authority})
	if err != nil {
		t.Fatal(err)
	}
	captured := make(chan models.CaptureTransaction, 4)
	address, err := server.Start(context.Background(), capture.Config{}, func(tx models.CaptureTransaction) error {
		captured <- tx
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer stopServer(t, server)
	first := &http.Transport{Proxy: http.ProxyURL(proxyURL(address))}
	second := &http.Transport{Proxy: http.ProxyURL(proxyURL(address))}
	defer first.CloseIdleConnections()
	defer second.CloseIdleConnections()
	send := func(transport *http.Transport) models.CaptureTransaction {
		t.Helper()
		client := &http.Client{Transport: transport, Timeout: 3 * time.Second}
		response, err := client.Get(origin.URL)
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(response.Body)
		response.Body.Close()
		if err != nil || response.StatusCode != http.StatusOK || string(body) != "ok" {
			t.Fatalf("response status=%d body=%q err=%v", response.StatusCode, body, err)
		}
		select {
		case tx := <-captured:
			return tx
		case <-time.After(3 * time.Second):
			t.Fatal("missing captured response")
			return models.CaptureTransaction{}
		}
	}
	initial := send(first)
	reused := send(first)
	separate := send(second)
	if initial.UsedExistingConnection || !reused.UsedExistingConnection || separate.UsedExistingConnection || opened.Load() != 2 {
		t.Fatalf("upstream reuse first=%t second=%t other client=%t opened=%d", initial.UsedExistingConnection, reused.UsedExistingConnection, separate.UsedExistingConnection, opened.Load())
	}
	if initial.ConnectionID == "" || initial.ConnectionID != reused.ConnectionID || initial.ConnectionID == separate.ConnectionID {
		t.Fatal("capture lost downstream connection attribution")
	}
	waitClosed := func(expected int32) {
		t.Helper()
		deadline := time.Now().Add(3 * time.Second)
		for closed.Load() < expected && time.Now().Before(deadline) {
			time.Sleep(10 * time.Millisecond)
		}
		if closed.Load() != expected {
			t.Fatalf("upstream sockets closed=%d, want %d", closed.Load(), expected)
		}
	}
	first.CloseIdleConnections()
	waitClosed(1)
	if tx := send(second); !tx.UsedExistingConnection || tx.ConnectionID != separate.ConnectionID {
		t.Fatal("closing the first client interrupted the second client's upstream")
	}
	stopServer(t, server)
	waitClosed(2)
}

func TestMITMForwardsH1WithVerifiedUpstream(t *testing.T) {
	origin := httptest.NewTLSServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		writer.Header().Set("X-Origin", "verified")
		_, _ = io.WriteString(writer, "ok")
	}))
	defer origin.Close()
	roots := x509.NewCertPool()
	roots.AddCert(origin.Certificate())
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()
	progressed := make(chan models.CaptureTransaction, 2)
	server, err := New(Config{
		ListenAddress: "127.0.0.1:0", Authority: authority, UpstreamRoots: roots,
		Stamp: func(tx *models.CaptureTransaction) { tx.Generation = 7 },
		Progress: func(transaction models.CaptureTransaction) {
			progressed <- transaction
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	captured := make(chan models.CaptureTransaction, 1)
	address, err := server.Start(ctx, capture.Config{}, func(tx models.CaptureTransaction) error {
		captured <- tx
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer stopServer(t, server)

	client := &http.Client{Transport: &http.Transport{
		Proxy: http.ProxyURL(proxyURL(address)),
		TLSClientConfig: &tls.Config{
			RootCAs: authority.Pool(), MinVersion: tls.VersionTLS12,
		},
		ForceAttemptHTTP2: false,
	}}
	response, err := client.Get(origin.URL + "/ready?token=secret")
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(response.Body)
	response.Body.Close()
	if response.StatusCode != http.StatusOK || string(body) != "ok" {
		t.Fatalf("status=%d body=%q", response.StatusCode, body)
	}
	var progress models.CaptureTransaction
	select {
	case progress = <-progressed:
		if progress.State != models.TxRequestSent || progress.Path != "/ready" ||
			progress.Fidelity != FidelityPending || progress.Generation != 7 {
			t.Fatalf("progress=%+v", progress)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for progress transaction")
	}
	receiving := <-progressed
	if receiving.State != models.TxReceiving || receiving.ID != progress.ID || receiving.ConnectionID == "" || receiving.Sequence != progress.Sequence {
		t.Fatalf("receiving=%+v", receiving)
	}
	select {
	case tx := <-captured:
		if tx.CaptureMode != "proxy_mitm" || tx.Path != "/ready" || tx.StatusCode != http.StatusOK {
			t.Fatalf("transaction=%+v", tx)
		}
		if tx.ID != progress.ID || tx.Generation != progress.Generation {
			t.Fatalf("progress id=%q completion id=%q", progress.ID, tx.ID)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for captured transaction")
	}
}

func TestMITMNeverDisablesUpstreamVerification(t *testing.T) {
	origin := httptest.NewTLSServer(http.HandlerFunc(func(writer http.ResponseWriter, _ *http.Request) {
		writer.WriteHeader(http.StatusOK)
	}))
	defer origin.Close()
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()
	server, err := New(Config{ListenAddress: "127.0.0.1:0", Authority: authority})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	captured := make(chan models.CaptureTransaction, 1)
	address, err := server.Start(ctx, capture.Config{}, func(tx models.CaptureTransaction) error {
		captured <- tx
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer stopServer(t, server)
	client := &http.Client{Transport: &http.Transport{
		Proxy: http.ProxyURL(proxyURL(address)),
		TLSClientConfig: &tls.Config{
			RootCAs: authority.Pool(), MinVersion: tls.VersionTLS12,
		},
		ForceAttemptHTTP2: false,
	}}
	response, err := client.Get(origin.URL)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusBadGateway {
		t.Fatalf("status=%d, want 502", response.StatusCode)
	}
	select {
	case tx := <-captured:
		if tx.State != models.TxFailed || !strings.Contains(tx.Error, "certificate") {
			t.Fatalf("transaction=%+v", tx)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for upstream verification failure")
	}
}

func TestH2OnlyALPNIsExplicitPassthrough(t *testing.T) {
	origin := httptest.NewUnstartedServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	origin.EnableHTTP2 = true
	origin.StartTLS()
	defer origin.Close()
	hostPort := strings.TrimPrefix(origin.URL, "https://")
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()
	progressed := make(chan models.CaptureTransaction, 1)
	server, err := New(Config{
		ListenAddress: "127.0.0.1:0", Authority: authority,
		Stamp:    func(tx *models.CaptureTransaction) { tx.Generation = 9 },
		Progress: func(tx models.CaptureTransaction) { progressed <- tx },
	})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	captured := make(chan models.CaptureTransaction, 1)
	address, err := server.Start(ctx, capture.Config{}, func(tx models.CaptureTransaction) error {
		captured <- tx
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := net.Dial("tcp", address)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := fmt.Fprintf(conn, "CONNECT %s HTTP/1.1\r\nHost: %s\r\n\r\n", hostPort, hostPort); err != nil {
		t.Fatal(err)
	}
	response, err := http.ReadResponse(bufio.NewReader(conn), &http.Request{Method: http.MethodConnect})
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusOK {
		t.Fatalf("CONNECT status=%d", response.StatusCode)
	}
	tlsConn := tls.Client(conn, &tls.Config{
		InsecureSkipVerify: true, // fixture origin is self-signed; proxy only tunnels this connection.
		NextProtos:         []string{"h2"}, MinVersion: tls.VersionTLS12,
	})
	if err := tlsConn.Handshake(); err != nil {
		t.Fatal(err)
	}
	if tlsConn.ConnectionState().NegotiatedProtocol != "h2" {
		t.Fatalf("ALPN=%q", tlsConn.ConnectionState().NegotiatedProtocol)
	}
	select {
	case progress := <-progressed:
		if progress.CaptureMode != CaptureModePassthrough ||
			progress.Fidelity != FidelityUnsupported ||
			progress.State != models.TxRequestSent ||
			progress.Path != "" || progress.Generation != 9 {
			t.Fatalf("passthrough progress=%+v", progress)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for h2 passthrough progress")
	}
	stopServer(t, server)
	select {
	case tx := <-captured:
		if tx.CaptureMode != CaptureModePassthrough ||
			tx.Fidelity != FidelityUnsupported ||
			tx.HTTPVersion != "h2" ||
			tx.Path != "" || tx.Generation != 9 {
			t.Fatalf("transaction=%+v", tx)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for h2 passthrough record")
	}
}

func TestTLSHandshakeFailureRetainsAttributionWithoutClaimingMITM(t *testing.T) {
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()
	process := &models.ProcessInstance{
		Key:  models.ProcessKey{PID: 42, StartTime: "2026-07-29T00:00:00Z"},
		Name: "pinned-client.exe", Attribution: "confirmed",
	}
	resolver := &fixedProcessResolver{process: process}
	server, err := New(Config{
		ListenAddress: "127.0.0.1:0", Authority: authority, Resolver: resolver,
	})
	if err != nil {
		t.Fatal(err)
	}
	captured := make(chan models.CaptureTransaction, 1)
	address, err := server.Start(context.Background(), capture.Config{}, func(tx models.CaptureTransaction) error {
		captured <- tx
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer stopServer(t, server)
	connection, err := net.Dial("tcp", address)
	if err != nil {
		t.Fatal(err)
	}
	defer connection.Close()
	if _, err := fmt.Fprint(connection, "CONNECT example.test:443 HTTP/1.1\r\nHost: example.test:443\r\n\r\n"); err != nil {
		t.Fatal(err)
	}
	response, err := http.ReadResponse(bufio.NewReader(connection), &http.Request{Method: http.MethodConnect})
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	tlsConnection := tls.Client(connection, &tls.Config{
		ServerName: "example.test", MinVersion: tls.VersionTLS12,
	})
	if err := tlsConnection.Handshake(); err == nil {
		t.Fatal("untrusted interception certificate unexpectedly succeeded")
	}
	select {
	case tx := <-captured:
		if tx.CaptureMode != CaptureModeNotCaptured ||
			tx.Fidelity != FidelityUnsupported ||
			tx.Coverage != "confirmed" ||
			tx.Process == nil ||
			tx.Process.Attribution != "confirmed" {
			t.Fatalf("handshake failure=%+v", tx)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for TLS handshake failure")
	}
}

func TestFailedPassthroughTunnelPreservesTerminalModeAndCoverage(t *testing.T) {
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()
	process := &models.ProcessInstance{
		Key:  models.ProcessKey{PID: 43, StartTime: "2026-07-29T00:00:00Z"},
		Name: "h2-client.exe", Attribution: "confirmed",
	}
	resolver := &fixedProcessResolver{process: process}
	progressed := make(chan models.CaptureTransaction, 1)
	server, err := New(Config{
		ListenAddress: "127.0.0.1:0", Authority: authority, Resolver: resolver,
		AllowPassthrough: map[string]time.Time{"example.test": time.Now().Add(time.Minute)},
		Progress:         func(tx models.CaptureTransaction) { progressed <- tx },
		DialContext: func(context.Context, string, string) (net.Conn, error) {
			return nil, errors.New("fixture upstream refused")
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	captured := make(chan models.CaptureTransaction, 1)
	address, err := server.Start(context.Background(), capture.Config{}, func(tx models.CaptureTransaction) error {
		captured <- tx
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer stopServer(t, server)
	connection, err := net.Dial("tcp", address)
	if err != nil {
		t.Fatal(err)
	}
	defer connection.Close()
	if _, err := fmt.Fprint(connection, "CONNECT example.test:443 HTTP/1.1\r\nHost: example.test:443\r\n\r\n"); err != nil {
		t.Fatal(err)
	}
	response, err := http.ReadResponse(bufio.NewReader(connection), &http.Request{Method: http.MethodConnect})
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	tlsConnection := tls.Client(connection, &tls.Config{
		InsecureSkipVerify: true, // upstream is never reached by this failure fixture.
		ServerName:         "example.test",
		NextProtos:         []string{"h2"},
		MinVersion:         tls.VersionTLS12,
	})
	if err := tlsConnection.Handshake(); err == nil {
		t.Fatal("failed upstream tunnel unexpectedly completed TLS")
	}
	var progress models.CaptureTransaction
	select {
	case progress = <-progressed:
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for failed-passthrough progress")
	}
	select {
	case tx := <-captured:
		if tx.ID != progress.ID ||
			tx.CaptureMode != CaptureModePassthrough ||
			tx.Fidelity != FidelityUnsupported ||
			tx.State != models.TxFailed ||
			tx.Coverage != "confirmed" ||
			tx.Process == nil {
			t.Fatalf("failed passthrough=%+v progress=%+v", tx, progress)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for failed passthrough")
	}
}

func TestPlainProxyResolvesProcessOncePerClientConnection(t *testing.T) {
	origin := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, _ *http.Request) {
		_, _ = io.WriteString(writer, "ok")
	}))
	defer origin.Close()
	originHost := strings.TrimPrefix(origin.URL, "http://")
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()
	resolver := &fixedProcessResolver{process: &models.ProcessInstance{
		Key:  models.ProcessKey{PID: 44, StartTime: "2026-07-29T00:00:00Z"},
		Name: "keepalive.exe", Attribution: "confirmed",
	}}
	server, err := New(Config{
		ListenAddress: "127.0.0.1:0", Authority: authority, Resolver: resolver,
	})
	if err != nil {
		t.Fatal(err)
	}
	captured := make(chan models.CaptureTransaction, 2)
	address, err := server.Start(context.Background(), capture.Config{}, func(tx models.CaptureTransaction) error {
		captured <- tx
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer stopServer(t, server)
	connection, err := net.Dial("tcp", address)
	if err != nil {
		t.Fatal(err)
	}
	defer connection.Close()
	reader := bufio.NewReader(connection)
	for index := 0; index < 2; index++ {
		if _, err := fmt.Fprintf(connection,
			"GET http://%s/request-%d HTTP/1.1\r\nHost: %s\r\nConnection: keep-alive\r\n\r\n",
			originHost, index, originHost); err != nil {
			t.Fatal(err)
		}
		response, err := http.ReadResponse(reader, &http.Request{Method: http.MethodGet})
		if err != nil {
			t.Fatal(err)
		}
		_, _ = io.ReadAll(response.Body)
		response.Body.Close()
	}
	for index := 0; index < 2; index++ {
		select {
		case <-captured:
		case <-time.After(3 * time.Second):
			t.Fatal("timed out waiting for plain transaction")
		}
	}
	if resolver.calls.Load() != 1 {
		t.Fatalf("resolver calls=%d, want one per client connection", resolver.calls.Load())
	}
}

func TestSystemProxyForwardsTrafficOutsideTheRecordingScope(t *testing.T) {
	for _, tlsEnabled := range []bool{false, true} {
		name := "HTTP"
		if tlsEnabled {
			name = "HTTPS"
		}
		t.Run(name, func(t *testing.T) {
			handler := http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
				_, _ = io.WriteString(writer, request.URL.Path)
			})
			startOrigin := httptest.NewServer
			if tlsEnabled {
				startOrigin = httptest.NewTLSServer
			}
			origin := startOrigin(handler)
			defer origin.Close()
			authority, err := NewAuthority(time.Now().UTC())
			if err != nil {
				t.Fatal(err)
			}
			defer authority.Close()
			server, err := New(Config{
				Authority: authority,
				RecordProcess: func(process *models.ProcessInstance) bool {
					return capture.AllowsProcess("selected", nil, []models.ProcessKey{{PID: 42, StartTime: "test"}}, process)
				},
				Resolver: &fixedProcessResolver{process: &models.ProcessInstance{
					Key: models.ProcessKey{PID: 43, StartTime: "test"}, Attribution: "confirmed",
				}},
				Progress: func(models.CaptureTransaction) { t.Error("unselected traffic published progress") },
			})
			if err != nil {
				t.Fatal(err)
			}
			address, err := server.Start(context.Background(), capture.Config{}, func(models.CaptureTransaction) error {
				t.Error("unselected traffic published a transaction")
				return nil
			})
			if err != nil {
				t.Fatal(err)
			}
			defer stopServer(t, server)
			// For HTTPS, the client trusts only the origin. TLS interception by
			// the capture proxy would fail this request.
			transport := origin.Client().Transport.(*http.Transport).Clone()
			transport.Proxy = http.ProxyURL(proxyURL(address))
			client := &http.Client{Transport: transport, Timeout: 3 * time.Second}
			defer client.CloseIdleConnections()
			response, err := client.Get(origin.URL + "/scope-test")
			if err != nil {
				t.Fatal(err)
			}
			defer response.Body.Close()
			body, err := io.ReadAll(response.Body)
			if err != nil || response.StatusCode != http.StatusOK || string(body) != "/scope-test" {
				t.Fatalf("status %d, body %q, error %v", response.StatusCode, body, err)
			}
		})
	}
}

func TestAuthorityExportsCertificateOnlyAndBoundsExpiry(t *testing.T) {
	now := time.Now().UTC()
	authority, err := NewAuthority(now)
	if err != nil {
		t.Fatal(err)
	}
	der := authority.CertificateDER()
	certificate, err := x509.ParseCertificate(der)
	if err != nil {
		t.Fatal(err)
	}
	if certificate.NotAfter.After(now.AddDate(1, 0, 1)) {
		t.Fatalf("CA expiry is too long: %s", certificate.NotAfter)
	}
	leaf, err := authority.LeafFor("example.test", now)
	if err != nil {
		t.Fatal(err)
	}
	parsedLeaf, err := x509.ParseCertificate(leaf.Certificate[0])
	if err != nil {
		t.Fatal(err)
	}
	if parsedLeaf.NotAfter.After(certificate.NotAfter) {
		t.Fatalf("leaf expiry %s exceeds CA %s", parsedLeaf.NotAfter, certificate.NotAfter)
	}
	authority.Close()
	if len(authority.CertificateDER()) != 0 {
		t.Fatal("certificate material remained available after close")
	}
}

func TestProxyRejectsNonLoopbackListener(t *testing.T) {
	authority, err := NewAuthority(time.Now().UTC())
	if err != nil {
		t.Fatal(err)
	}
	defer authority.Close()
	if _, err := New(Config{ListenAddress: "0.0.0.0:0", Authority: authority}); err == nil {
		t.Fatal("non-loopback listener was accepted")
	}
}

func stopServer(t *testing.T, server *Server) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := server.Stop(ctx); err != nil {
		t.Fatal(err)
	}
}
