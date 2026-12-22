package comautomation

import (
	"context"
	"testing"
	"time"

	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture/automation"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/models"
)

func TestEventPrimeUpdateDiscardAndSessionReset(t *testing.T) {
	rows := []models.CaptureTransaction{{ID: "one", Method: "GET", StatusCode: 200}}
	version := uint64(1)
	generation := uint64(0)
	c := New(func(_ context.Context, call automation.Call) (any, error) {
		switch call.Command {
		case "status":
			return capture.Session{ID: "session", State: capture.StateRunning, Generation: generation}, nil
		case "stats":
			return capture.Stats{SnapshotVersion: version}, nil
		case "legacy-log":
			return rows, nil
		}
		return nil, nil
	})
	ctx := context.Background()
	cursor := &eventCursor{}
	if events, e := c.pollEvents(ctx, cursor, true); e != nil || len(events) != 0 {
		t.Fatal(events, e)
	}
	rows = append(rows, models.CaptureTransaction{ID: "two", Method: "POST", StatusCode: 201})
	version++
	events, e := c.pollEvents(ctx, cursor, false)
	if e != nil || len(events) != 1 || !events[0].New || events[0].ID != "two" {
		t.Fatal(events, e)
	}
	rows[1].StatusCode = 202
	version++
	events, e = c.pollEvents(ctx, cursor, false)
	if e != nil || len(events) != 1 || events[0].New {
		t.Fatal(events, e)
	}
	c.discardEntry("two", cursor.Source)
	if events, e = c.pollEvents(ctx, cursor, false); e != nil || len(events) != 0 {
		t.Fatal(events, e)
	}
	log, e := c.Invoke(ctx, "Log", nil, false)
	if e != nil {
		t.Fatal(e)
	}
	if count, _ := log.(Object).Invoke(ctx, "Count", nil, false); count != 1 {
		t.Fatal("discard did not update live log", count)
	}
	rows = []models.CaptureTransaction{{ID: "three"}}
	generation++
	version++
	events, e = c.pollEvents(ctx, cursor, false)
	if e != nil || len(events) != 1 || !events[0].New {
		t.Fatal(events, e)
	}
	c.discardEntry("three", "obsolete-source")
	if c.omittedIDs["three"] {
		t.Fatal("stale callback discarded replacement entry")
	}
	if len(cursor.Seen) != 1 {
		t.Fatal("stale subscription state retained")
	}
}

func TestReceivingUpdateDoesNotConsumeCompletedUpdate(t *testing.T) {
	var rows, progress []models.CaptureTransaction
	version := uint64(1)
	active := true
	c := New(func(_ context.Context, call automation.Call) (any, error) {
		switch call.Command {
		case "status":
			return capture.Session{ID: "session", State: capture.StateRunning, Generation: 2}, nil
		case "stats":
			return capture.Stats{SnapshotVersion: version}, nil
		case "legacy-log":
			return rows, nil
		}
		return nil, nil
	})
	c.sessionID = "session"
	c.responseProgress = func(id capture.SessionID, generation uint64, requestID string) ([]models.CaptureTransaction, bool) {
		if id != "session" || generation != 2 || requestID != "" {
			t.Errorf("incorrect progress source: %s generation %d", id, generation)
		}
		return progress, active
	}

	cursor := &eventCursor{}
	poll := func(prime bool) []logEvent {
		t.Helper()
		events, err := c.pollEvents(context.Background(), cursor, prime)
		if err != nil {
			t.Fatal(err)
		}
		return events
	}
	checkUpdate := func(events []logEvent, id string, complete bool) {
		t.Helper()
		if len(events) != 1 || events[0].New || events[0].ID != id {
			t.Fatal(events)
		}
		props := events[0].Entry.(Typed).Object.(Properties)
		if props["IsComplete"] != complete || props["HTTPStatusCode"] != 200 {
			t.Fatal(props)
		}
	}
	if events := poll(true); len(events) != 0 {
		t.Fatal(events)
	}
	progress = []models.CaptureTransaction{{ID: "slow", Generation: 2, State: models.TxReceiving, StatusCode: 200}}
	checkUpdate(poll(false), "slow", false)
	if events := poll(false); len(events) != 0 {
		t.Fatal("duplicate receiving update", events)
	}
	active = false
	if events := poll(false); len(events) != 0 {
		t.Fatal("a paused capture published progress", events)
	}
	active = true
	if events := poll(false); len(events) != 0 {
		t.Fatal("resuming replayed an unchanged receiving update", events)
	}

	c.rememberAdmission("session", 2, "slow")
	row := progress[0]
	row.State = models.TxComplete
	rows = append(rows, row)
	version++
	checkUpdate(poll(false), "slow", true)
	if events := poll(false); len(events) != 0 {
		t.Fatal("a reported completion was repeated or overwritten by progress", events)
	}

	c.rememberAdmission("session", 2, "fast")
	rows = append(rows, models.CaptureTransaction{ID: "fast", Generation: 2, State: models.TxComplete, StatusCode: 200})
	version++
	checkUpdate(poll(false), "fast", true)
}

func TestPeriodicRefreshTracksFirstAdmittedRequest(t *testing.T) {
	now := time.Unix(1000, 0)
	c := New(nil)
	c.sessionID = "session"
	c.firstProgress = firstProgress{"first", 3, now}
	active := true
	pending := map[string]models.CaptureTransaction{
		"first":  {ID: "first", State: models.TxRequestSent, Generation: 3},
		"second": {ID: "second", State: models.TxReceiving, Generation: 3},
	}
	c.responseProgress = func(id capture.SessionID, generation uint64, requestID string) ([]models.CaptureTransaction, bool) {
		if id != "session" || generation != 3 || requestID != "first" {
			t.Errorf("wrong refresh target: %s %d %s", id, generation, requestID)
		}
		if tx, ok := pending[requestID]; ok {
			return []models.CaptureTransaction{tx}, active
		}
		return nil, active
	}
	cursor := &eventCursor{}
	check := func(offset time.Duration, wanted bool, status int) {
		t.Helper()
		event, ok := c.refreshProgress(cursor, now.Add(offset))
		if ok != wanted {
			t.Fatalf("refresh at %v: %v, expected %v", offset, ok, wanted)
		}
		if wanted {
			props := event.Entry.(Typed).Object.(Properties)
			if event.New || event.ID != "first" || props["IsComplete"] != false {
				t.Fatal(event, props)
			}
			code, err := integer(props["HTTPStatusCode"])
			if err != nil || code != int64(status) {
				t.Fatal(code, err, props)
			}
		}
	}
	check(100*time.Millisecond, false, 0)
	check(400*time.Millisecond, true, -1)
	check(450*time.Millisecond, false, 0)
	check(800*time.Millisecond, true, -1)
	pending["first"] = models.CaptureTransaction{ID: "first", State: models.TxReceiving, StatusCode: 200, Generation: 3}
	active = false
	check(1200*time.Millisecond, false, 0)
	active = true
	check(1600*time.Millisecond, true, 200)
	delete(pending, "first")
	check(2*time.Second, false, 0)
	c.resetAdmissionHistory()
	check(2400*time.Millisecond, false, 0)
}
