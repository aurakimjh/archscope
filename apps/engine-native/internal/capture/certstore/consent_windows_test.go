//go:build windows

package certstore

import (
	"reflect"
	"testing"
	"time"
)

func TestConsentPresentationOnlySelectsNewVisibleDialogs(t *testing.T) {
	existing, presented := map[uintptr]bool{1: true}, map[uintptr]bool{}
	windows := []consentWindow{{1, true, true}, {2, false, true}, {3, true, false}, {4, true, true}, {0, true, true}}
	if got := newConsentDialogs(windows, existing, presented); !reflect.DeepEqual(got, []uintptr{4}) {
		t.Fatalf("presented unrelated/hidden/old windows: %v", got)
	}
	if got := newConsentDialogs(windows, existing, presented); len(got) != 0 {
		t.Fatalf("repeatedly stole focus: %v", got)
	}
	windows[2].visible = true
	if got := newConsentDialogs(windows, existing, presented); !reflect.DeepEqual(got, []uintptr{3}) {
		t.Fatalf("newly visible dialog was missed: %v", got)
	}
}

func TestConsentPresentationStopsWithOperationWithoutWaitingForDeadline(t *testing.T) {
	started := time.Now()
	finish := prepareConsentPresentation()
	finish()
	if elapsed := time.Since(started); elapsed > time.Second {
		t.Fatalf("presenter delayed completed operation by %s", elapsed)
	}
}
