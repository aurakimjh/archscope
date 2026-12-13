// Package systemproxy temporarily routes the Windows user's proxy-aware apps
// through the capture listener and restores the settings it owns.
package systemproxy

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/netip"
	"os"
	"path/filepath"
)

const (
	direct = 1 << iota
	proxyEnabled
	pacEnabled
	autoDetect
)

type settings struct {
	Flags  uint32
	Server string
}

type systemSettings interface {
	read() (settings, error)
	write(settings) error
	notify()
}

type journal struct {
	Token            string
	Previous, Active settings
}

func newJournal(token, address string, previous settings) (journal, error) {
	endpoint, err := netip.ParseAddrPort(address)
	if err != nil || endpoint.Addr().String() != "127.0.0.1" || endpoint.Port() == 0 {
		return journal{}, errors.New("automatic proxy requires a 127.0.0.1 capture listener")
	}
	if previous.Flags&(proxyEnabled|pacEnabled) != 0 {
		return journal{}, errors.New("Windows already has an active proxy or PAC URL; use another capture method")
	}
	return journal{Token: token, Previous: previous, Active: settings{Flags: direct | proxyEnabled, Server: address}}, nil
}

// publish writes the recovery information before any user setting can change.
func (j journal) publish(path string) error {
	file, err := os.CreateTemp(filepath.Dir(path), ".proxy-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	writeErr := json.NewEncoder(file).Encode(j)
	if writeErr == nil {
		writeErr = file.Sync()
	}
	if err = errors.Join(writeErr, file.Close()); err != nil {
		return err
	}
	return os.Rename(file.Name(), path)
}

func restore(path, token string, system systemSettings) error {
	file, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	var saved journal
	data, readErr := io.ReadAll(io.LimitReader(file, (1<<20)+1))
	if err := errors.Join(readErr, file.Close()); err != nil {
		return err
	}
	if len(data) > 1<<20 || json.Unmarshal(data, &saved) != nil {
		return errors.New("invalid automatic proxy recovery journal")
	}
	valid, err := newJournal(saved.Token, saved.Active.Server, saved.Previous)
	if err != nil || valid != saved || saved.Token == "" {
		return errors.New("invalid automatic proxy recovery settings")
	}
	if token != "" && saved.Token != token {
		return nil
	}
	current, err := system.read()
	if err != nil {
		return err
	}
	if current.Server == saved.Active.Server {
		// WinINet can leave one option applied even when setting the list fails.
		// Restore only the fields that still hold the value we supplied.
		next := current
		next.Server = saved.Previous.Server
		switch current.Flags {
		case saved.Active.Flags:
			next.Flags = saved.Previous.Flags
		case saved.Previous.Flags:
			// The server was written before the flags; keep the original flags.
		default:
			// A later settings change still points at our listener. Remove that
			// route and keep the user's other flags intact.
			next.Flags = current.Flags &^ proxyEnabled
		}
		if next != current {
			if err := system.write(next); err != nil {
				return fmt.Errorf("restore Windows proxy settings: %w", err)
			}
			system.notify()
		}
	} else if current.Server == saved.Previous.Server && current.Flags == saved.Active.Flags {
		// The flags may have changed before a proxy-server write failed.
		if err := system.write(saved.Previous); err != nil {
			return fmt.Errorf("restore Windows proxy flags: %w", err)
		}
		system.notify()
	}
	err = os.Remove(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return err
}
