//go:build windows

package certstore

import (
	"runtime"
	"sync"
	"sync/atomic"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	consentUser32            = windows.NewLazySystemDLL("user32.dll")
	consentEnumThreadWindows = consentUser32.NewProc("EnumThreadWindows")
	consentGetClassName      = consentUser32.NewProc("GetClassNameW")
	consentIsVisible         = consentUser32.NewProc("IsWindowVisible")
	consentSetForeground     = consentUser32.NewProc("SetForegroundWindow")
	consentBringToTop        = consentUser32.NewProc("BringWindowToTop")
	consentFlash             = consentUser32.NewProc("FlashWindow")
	consentEnumCallback      = windows.NewCallback(collectConsentWindow)
	consentEnumerations      sync.Map
	consentEnumerationID     atomic.Uintptr
)

type consentWindow struct {
	handle          uintptr
	dialog, visible bool
}

func collectConsentWindow(handle, state uintptr) uintptr {
	value, exists := consentEnumerations.Load(state)
	if !exists {
		return 1
	}
	windowsOnThread := value.(*[]consentWindow)
	var name [64]uint16
	n, _, _ := consentGetClassName.Call(handle, uintptr(unsafe.Pointer(&name[0])), uintptr(len(name)))
	visible, _, _ := consentIsVisible.Call(handle)
	*windowsOnThread = append(*windowsOnThread, consentWindow{handle: handle, dialog: n > 0 && windows.UTF16ToString(name[:]) == "#32770", visible: visible != 0})
	return 1
}

func threadConsentWindows(thread uint32) []consentWindow {
	var found []consentWindow
	var id uintptr
	for {
		id = consentEnumerationID.Add(1)
		if id == 0 {
			continue
		}
		if _, exists := consentEnumerations.LoadOrStore(id, &found); !exists {
			break
		}
	}
	defer consentEnumerations.Delete(id)
	consentEnumThreadWindows.Call(uintptr(thread), consentEnumCallback, id)
	return found
}

func newConsentDialogs(found []consentWindow, existing, presented map[uintptr]bool) []uintptr {
	var result []uintptr
	for _, candidate := range found {
		if candidate.handle != 0 && candidate.dialog && candidate.visible && !existing[candidate.handle] && !presented[candidate.handle] {
			presented[candidate.handle] = true
			result = append(result, candidate.handle)
		}
	}
	return result
}

// CryptoAPI's root-store mutation APIs have no owner-HWND argument. Keep the
// calling thread stable and present only a new visible native dialog created on
// that thread during this operation. Never send keys, click a choice, dismiss a
// prompt, change its contents, or suppress the Windows consent requirement.
func prepareConsentPresentation() func() {
	runtime.LockOSThread()
	thread := windows.GetCurrentThreadId()
	existing := map[uintptr]bool{}
	for _, window := range threadConsentWindows(thread) {
		existing[window.handle] = true
	}
	stop, finished := make(chan struct{}), make(chan struct{})
	go func() {
		defer close(finished)
		ticker := time.NewTicker(50 * time.Millisecond)
		defer ticker.Stop()
		deadline := time.NewTimer(30 * time.Second)
		defer deadline.Stop()
		presented := map[uintptr]bool{}
		for {
			select {
			case <-stop:
				return
			case <-deadline.C:
				return
			case <-ticker.C:
				for _, handle := range newConsentDialogs(threadConsentWindows(thread), existing, presented) {
					select {
					case <-stop:
						return
					default:
					}
					consentBringToTop.Call(handle)
					if ok, _, _ := consentSetForeground.Call(handle); ok == 0 {
						// Respect Windows foreground restrictions; request attention.
						consentFlash.Call(handle, 1)
					}
				}
			}
		}
	}()
	return func() { close(stop); <-finished; runtime.UnlockOSThread() }
}
