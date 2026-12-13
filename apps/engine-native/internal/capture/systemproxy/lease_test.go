package systemproxy

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

type fakeSystem struct {
	current       settings
	writeErr      error
	notifications int
}

func (s *fakeSystem) read() (settings, error) { return s.current, nil }

func (s *fakeSystem) write(value settings) error {
	if s.writeErr != nil {
		return s.writeErr
	}
	s.current = value
	return nil
}

func (s *fakeSystem) notify() { s.notifications++ }

func TestRestoreOnlyChangesOwnedProxySettings(t *testing.T) {
	previous := settings{Flags: direct | autoDetect, Server: "unused.example:8080"}
	saved, err := newJournal("token", "127.0.0.1:51501", previous)
	if err != nil {
		t.Fatal(err)
	}
	other := settings{Flags: direct | proxyEnabled, Server: "changed.example:8898"}
	for _, tc := range []struct {
		name         string
		current      settings
		want         settings
		notification int
	}{
		{"normal stop or crash recovery", saved.Active, previous, 1},
		{"already restored", previous, previous, 0},
		{"only server write succeeded", settings{Flags: previous.Flags, Server: saved.Active.Server}, previous, 1},
		{"only flags write succeeded", settings{Flags: saved.Active.Flags, Server: previous.Server}, previous, 1},
		{"user selected a different proxy", other, other, 0},
		{"user enabled PAC during capture", settings{Flags: direct | proxyEnabled | pacEnabled, Server: saved.Active.Server},
			settings{Flags: direct | pacEnabled, Server: previous.Server}, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "system-proxy.json")
			if err := saved.publish(path); err != nil {
				t.Fatal(err)
			}
			system := &fakeSystem{current: tc.current}
			if err := restore(path, "token", system); err != nil {
				t.Fatal(err)
			}
			if system.current != tc.want || system.notifications != tc.notification {
				t.Fatalf("got %+v, want %+v and %d notifications", system, tc.want, tc.notification)
			}
			if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
				t.Fatalf("recovery journal should have been removed: %v", err)
			}
		})
	}
}

func TestRestoreLeavesRetryableJournalAndIgnoresAnOlderWatchdog(t *testing.T) {
	path := filepath.Join(t.TempDir(), "system-proxy.json")
	saved, err := newJournal("new-token", "127.0.0.1:51502", settings{Flags: direct})
	if err != nil {
		t.Fatal(err)
	}
	if err := saved.publish(path); err != nil {
		t.Fatal(err)
	}
	system := &fakeSystem{current: saved.Active}
	if err := restore(path, "old-token", system); err != nil || system.current != saved.Active {
		t.Fatalf("old watchdog changed the active route: %+v, %v", system, err)
	}
	system.writeErr = errors.New("temporary write failure")
	if err := restore(path, "new-token", system); !errors.Is(err, system.writeErr) {
		t.Fatalf("unexpected error: %v", err)
	}
	system.writeErr = nil
	if err := restore(path, "", system); err != nil || system.current != saved.Previous {
		t.Fatalf("startup recovery did not retry: %+v, %v", system, err)
	}
}

func TestActiveProxyAndPACPreventAutomaticSetup(t *testing.T) {
	for _, flags := range []uint32{direct | proxyEnabled, direct | pacEnabled} {
		if _, err := newJournal("token", "127.0.0.1:51503", settings{Flags: flags}); err == nil {
			t.Fatalf("active proxy settings %#x should be rejected", flags)
		}
	}
}
