// Windows service and interactive HTTP client for the isolated T-613 scope test.
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc"
)

const root = `C:\ArchScopeLab\scope-t613-retest`
const serviceName = "ArchScopeT613ScopeClient"
const peer = "http://192.168.56.1/scope/"

var fixtureID = regexp.MustCompile(`^(base|all|current|selected|stale)-[a-f0-9]{12}-(service|current|other)-[12]$`)

func publish(path string, value any) error {
	body, err := json.Marshal(value)
	if err != nil {
		return err
	}
	tmp := path + ".pending"
	if err := os.WriteFile(tmp, body, 0600); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func runClient(ctx context.Context, role string) error {
	dir := filepath.Join(root, role)
	pid := uint32(os.Getpid())
	var session uint32
	if err := windows.ProcessIdToSessionId(pid, &session); err != nil {
		return err
	}
	handle := windows.CurrentProcess()
	var started, exited, kernel, user windows.Filetime
	if err := windows.GetProcessTimes(handle, &started, &exited, &kernel, &user); err != nil {
		return err
	}
	if err := publish(filepath.Join(dir, "ready.json"), map[string]any{
		"pid": pid, "session": session, "startTime": time.Unix(0, started.Nanoseconds()).UTC().Format(time.RFC3339Nano),
	}); err != nil {
		return err
	}
	client := http.Client{
		Transport: &http.Transport{DisableKeepAlives: true},
		Timeout:   8 * time.Second,
		CheckRedirect: func(_ *http.Request, _ []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	ticker := time.NewTicker(120 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			if err := handleRequests(ctx, client, dir); err != nil {
				return err
			}
		}
	}
}

func handleRequests(ctx context.Context, client http.Client, dir string) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return fmt.Errorf("read fixture mailbox: %w", err)
	}
	for _, entry := range entries {
		id, ok := strings.CutSuffix(entry.Name(), ".send")
		if !ok || entry.IsDir() || !fixtureID.MatchString(id) {
			continue
		}
		resultPath := filepath.Join(dir, id+".json")
		if _, err := os.Stat(resultPath); err == nil {
			continue
		} else if !os.IsNotExist(err) {
			return err
		}
		result := map[string]any{"id": id}
		request, err := http.NewRequestWithContext(ctx, http.MethodGet, peer+id, nil)
		if err == nil {
			response, requestErr := client.Do(request)
			err = requestErr
			if err == nil {
				body, bodyErr := io.ReadAll(io.LimitReader(response.Body, 256))
				response.Body.Close()
				err = bodyErr
				result["status"] = response.StatusCode
				result["exactBody"] = string(body) == "T613:"+id
			}
		}
		if err != nil {
			result["error"] = err.Error()
		}
		if err := publish(resultPath, result); err != nil {
			return fmt.Errorf("write fixture response: %w", err)
		}
	}
	return nil
}

func runLogged(ctx context.Context, role string) error {
	err := runClient(ctx, role)
	if err != nil {
		_ = publish(filepath.Join(root, role, "client-error.json"), map[string]string{"error": err.Error()})
	}
	return err
}

type clientService struct{}

func (clientService) Execute(_ []string, requests <-chan svc.ChangeRequest, updates chan<- svc.Status) (bool, uint32) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	updates <- svc.Status{State: svc.StartPending}
	done := make(chan error, 1)
	go func() { done <- runLogged(ctx, "service") }()
	status := svc.Status{State: svc.Running, Accepts: svc.AcceptStop | svc.AcceptShutdown}
	updates <- status
	for {
		select {
		case err := <-done:
			if err != nil {
				return true, 1
			}
			return false, 0
		case request := <-requests:
			switch request.Cmd {
			case svc.Interrogate:
				updates <- status
			case svc.Stop, svc.Shutdown:
				updates <- svc.Status{State: svc.StopPending}
				cancel()
				if err := <-done; err != nil {
					return true, 1
				}
				return false, 0
			}
		}
	}
}

func main() {
	var err error
	switch {
	case len(os.Args) == 2 && os.Args[1] == "service":
		err = svc.Run(serviceName, clientService{})
	case len(os.Args) == 2 && (os.Args[1] == "current" || os.Args[1] == "other"):
		err = runLogged(context.Background(), os.Args[1])
	default:
		err = fmt.Errorf("invalid fixture role")
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
