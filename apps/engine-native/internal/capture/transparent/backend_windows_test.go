//go:build windows

package transparent

import (
	"context"
	"errors"
	"os"
	"syscall"
	"testing"
	"time"
	"unsafe"

	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture/proxy"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/models"
	"golang.org/x/sys/windows"
)

func TestWinDivertAddressABI(t *testing.T) {
	if unsafe.Sizeof(nativeAddress{}) != 80 || unsafe.Offsetof(nativeAddress{}.Data) != 16 {
		t.Fatal("WinDivert address ABI mismatch")
	}
}

func TestWinDivertOpenRetry(t *testing.T) {
	t.Run("object conflict", func(t *testing.T) {
		attempts := 0
		handle, err := openWinDivert(context.Background(), func() (uintptr, syscall.Errno) {
			attempts++
			if attempts == 1 {
				return ^uintptr(0), syscall.Errno(windows.FWP_E_ALREADY_EXISTS)
			}
			return 1, 0
		})
		if err != nil || handle != 1 || attempts != 2 {
			t.Fatalf("open = (%d, %v) after %d attempts, want a successful retry", handle, err, attempts)
		}
	})
	t.Run("disabled driver", func(t *testing.T) {
		attempts := 0
		_, err := openWinDivert(context.Background(), func() (uintptr, syscall.Errno) {
			attempts++
			return ^uintptr(0), windows.ERROR_SERVICE_DISABLED
		})
		if !errors.Is(err, windows.ERROR_SERVICE_DISABLED) || attempts != 1 {
			t.Fatalf("open error = %v after %d attempts, want immediate ERROR_SERVICE_DISABLED", err, attempts)
		}
	})
	t.Run("cancel while retrying", func(t *testing.T) {
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		attempts := 0
		_, err := openWinDivert(ctx, func() (uintptr, syscall.Errno) {
			attempts++
			cancel()
			return ^uintptr(0), syscall.Errno(windows.FWP_E_ALREADY_EXISTS)
		})
		if !errors.Is(err, context.Canceled) || attempts != 1 {
			t.Fatalf("open error = %v after %d attempts, want cancellation", err, attempts)
		}
	})
}

func TestWinDivertReceiveShutdownAndRestart(t *testing.T) {
	if os.Getenv("ARCHSCOPE_RUN_WINDIVERT_RECEIVE_E2E") != "1" {
		t.Skip("requires elevated Windows with the verified WinDivert package in an isolated test environment")
	}
	authority, err := proxy.NewAuthority(time.Now())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(authority.Close)

	start := func() *adapter {
		t.Helper()
		capturer, err := New(proxy.Config{Authority: authority})
		if err != nil {
			t.Fatal(err)
		}
		a := capturer.(*adapter)
		t.Cleanup(func() { _ = a.Stop(context.Background()) })
		if _, err := a.Start(context.Background(), capture.Config{ProcessScope: "selected"}, func(models.CaptureTransaction) error { return nil }); err != nil {
			t.Fatal(err)
		}
		return a
	}

	a := start()
	shutdown, err := windows.GetProcAddress(a.driver.library, "WinDivertShutdown")
	if err != nil {
		t.Fatal(err)
	}
	const shutdownReceive = 1 // WINDIVERT_SHUTDOWN_RECV in WinDivert 2.2.
	if result, _, callErr := syscall.SyscallN(shutdown, a.driver.handle, shutdownReceive); result == 0 {
		t.Fatalf("WinDivertShutdown: %v", callErr)
	}
	select {
	case err := <-a.Errors():
		if !errors.Is(err, windows.ERROR_NO_DATA) {
			t.Fatalf("receive failure = %v, want ERROR_NO_DATA", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("WinDivert receive failure was not reported")
	}
	if err := a.Stop(context.Background()); !errors.Is(err, windows.ERROR_NO_DATA) {
		t.Fatalf("stopped adapter error = %v, want ERROR_NO_DATA", err)
	}
	if err := start().Stop(context.Background()); err != nil {
		t.Fatalf("stop after restarting capture: %v", err)
	}
}
