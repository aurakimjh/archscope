//go:build !windows

package systemproxy

import "errors"

func Start(string) (func() error, error) {
	return nil, errors.New("automatic system proxy requires Windows")
}

func Recover() error { return nil }

func RunWatchdog([]string) (bool, error) { return false, nil }
