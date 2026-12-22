package stream

import (
	"context"
	"testing"
	"time"

	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture/admission"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture/store"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/models"
)

func TestAdmissionRejectsRedactedCompletionAndAbortedProgressBeforeStorage(t *testing.T) {
	st := testStore(t)
	calls := 0
	p, e := New(Config{Store: st, SessionID: "s", RetainUnattributedMetadata: true, Admit: func(_ context.Context, tx models.CaptureTransaction) (bool, error) {
		calls++
		if tx.URL != "http://example.test/?token=%5BREDACTED%5D" || tx.Request.BodyPreview != "" {
			t.Errorf("unredacted admission: %+v", tx)
		}
		return false, nil
	}})
	if e != nil {
		t.Fatal(e)
	}
	tx := models.CaptureTransaction{ID: "denied", URL: "http://example.test/?token=secret", State: models.TxComplete, Request: models.HTTPMessage{BodyPreview: "payload"}}
	if e = p.Submit(context.Background(), tx); e != nil {
		t.Fatal(e)
	}
	tx.ID = "unfinished"
	tx.State = models.TxRequestSent
	if e = p.TrackProgress(tx); e != nil {
		t.Fatal(e)
	}
	if e = p.Close(); e != nil {
		t.Fatal(e)
	}
	page, e := st.Fetch(store.Filter{}, "", 10)
	if e != nil || len(page.Items) != 0 || calls != 2 {
		t.Fatal(page, calls, e)
	}
	stats := p.Stats(capture.StateFinalized)
	if stats.Persisted != 0 || stats.Captured != 0 || stats.Dropped != 2 || len(p.LiveWindow()) != 0 {
		t.Fatal(stats, p.LiveWindow())
	}
}

func TestProgressAdmissionSurvivesRolloverAndUnsubscribe(t *testing.T) {
	st := testStore(t)
	var early, terminal []string
	listening := true
	p, err := New(Config{
		Store: st, SessionID: "s", LiveWindow: 1, QueueRecords: 3, RetainUnattributedMetadata: true,
		AdmitProgress: func(_ context.Context, tx models.CaptureTransaction) (bool, bool) {
			if !listening {
				return true, false
			}
			if tx.State != models.TxRequestSent || tx.URL != "http://example.test/?token=%5BREDACTED%5D" || tx.Request.BodyPreview != "" {
				t.Errorf("incorrect progress admission snapshot: %+v", tx)
			}
			early = append(early, tx.ID)
			return tx.ID != "discard", true
		},
		Admit: func(_ context.Context, tx models.CaptureTransaction) (bool, error) {
			terminal = append(terminal, tx.ID)
			return true, nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	defer p.Close()
	tx := models.CaptureTransaction{State: models.TxRequestSent, URL: "http://example.test/?token=secret",
		Request: models.HTTPMessage{BodyPreview: "payload"}}
	for _, id := range []string{"keep", "discard", "pending"} {
		tx.ID = id
		if err := p.TrackProgress(tx); err != nil {
			t.Fatal(err)
		}
		first := p.AdmittedResponses(id)
		if id == "discard" {
			if len(first) != 0 {
				t.Fatal("discarded request could be refreshed", first)
			}
		} else if len(first) != 1 || first[0].ID != id || first[0].State != models.TxRequestSent {
			t.Fatal("incorrect request metadata before headers", first)
		}
		receiving := tx
		receiving.State, receiving.StatusCode = models.TxReceiving, 200
		if err := p.TrackProgress(receiving); err != nil {
			t.Fatal(err)
		}
		rows := p.AdmittedResponses("")
		if id == "discard" {
			if len(rows) != 1 || rows[0].ID != "keep" {
				t.Fatal("discarded response became visible", rows)
			}
		} else if len(rows) != 1 || rows[0].ID != id || rows[0].State != models.TxReceiving ||
			rows[0].StatusCode != 200 || rows[0].Request.BodyPreview != "" {
			t.Fatal("incorrect admitted response metadata", rows)
		}
	}
	listening = false
	tx.ID, tx.State = "discard", models.TxReceiving
	if err := p.TrackProgress(tx); err != nil {
		t.Fatal(err)
	}
	if rows := p.LiveWindow(); len(rows) != 1 || rows[0].ID != "pending" {
		t.Fatalf("discarded request returned to the live window: %+v", rows)
	}
	// The three in-flight decisions occupy all slots. This request uses the
	// existing terminal path and cannot evict a cached discard.
	tx.ID, tx.State = "overflow", models.TxRequestSent
	if err := p.TrackProgress(tx); err != nil {
		t.Fatal(err)
	}
	tx.State = models.TxComplete
	for _, id := range []string{"discard", "keep", "pending", "overflow"} {
		tx.ID = id
		if err := p.Submit(context.Background(), tx); err != nil {
			t.Fatal(err)
		}
		if pending := p.AdmittedResponses(id); len(pending) != 0 {
			t.Fatal("finished request could still be refreshed", pending)
		}
	}
	page, err := st.Fetch(store.Filter{}, "", 10)
	if err != nil || len(page.Items) != 3 {
		t.Fatal(page, err)
	}
	for i, id := range []string{"keep", "pending", "overflow"} {
		if page.Items[i].Transaction.ID != id {
			t.Fatal(page.Items)
		}
	}
	if len(early) != 3 || len(terminal) != 1 || terminal[0] != "overflow" {
		t.Fatal(early, terminal)
	}
	stats := p.Stats(capture.StateRunning)
	if stats.Observed != 4 || stats.Captured != 3 || stats.Persisted != 3 || stats.Dropped != 1 {
		t.Fatal(stats)
	}
}

func TestProgressAdmissionFallsBackAfterClear(t *testing.T) {
	var terminal []string
	p, err := New(Config{
		Store: testStore(t), SessionID: "s", RequireGeneration: true, RetainUnattributedMetadata: true,
		AdmitProgress: func(_ context.Context, tx models.CaptureTransaction) (bool, bool) {
			return tx.Generation != 0, tx.Generation == 0
		},
		Admit: func(_ context.Context, tx models.CaptureTransaction) (bool, error) {
			terminal = append(terminal, tx.ID)
			return true, nil
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	defer p.Close()
	tx := models.CaptureTransaction{ID: "same-id", State: models.TxRequestSent}
	p.Stamp(&tx)
	if err = p.TrackProgress(tx); err != nil {
		t.Fatal(err)
	}
	if _, err = p.Clear(); err != nil {
		t.Fatal(err)
	}
	tx.State = models.TxComplete
	if err = p.Submit(context.Background(), tx); err != nil {
		t.Fatal(err)
	}
	p.Stamp(&tx)
	tx.State = models.TxRequestSent
	if err = p.TrackProgress(tx); err != nil {
		t.Fatal(err)
	}
	tx.State = models.TxComplete
	if err = p.Submit(context.Background(), tx); err != nil {
		t.Fatal(err)
	}
	if len(terminal) != 1 || p.Stats(capture.StateRunning).Persisted != 1 {
		t.Fatal(terminal, p.Stats(capture.StateRunning))
	}
}

func TestPendingAdmissionIsReleasedBeforeClearAndClose(t *testing.T) {
	for _, clear := range []bool{true, false} {
		t.Run(map[bool]string{true: "clear", false: "stop"}[clear], func(t *testing.T) {
			h := admission.New()
			entered := make(chan struct{}, 1)
			key, release, e := h.Register(func(ctx context.Context, _ string, _ models.CaptureTransaction) (bool, error) {
				entered <- struct{}{}
				<-ctx.Done()
				return false, ctx.Err()
			})
			if e != nil {
				t.Fatal(e)
			}
			defer release()
			h.Begin("s", key, 0)
			p, e := New(Config{Store: testStore(t), SessionID: "s", RetainUnattributedMetadata: true, Admit: func(ctx context.Context, tx models.CaptureTransaction) (bool, error) { return h.Decide(ctx, "s", tx) }})
			if e != nil {
				t.Fatal(e)
			}
			submitted := make(chan error, 1)
			go func() {
				submitted <- p.Submit(context.Background(), models.CaptureTransaction{ID: "pending", State: models.TxComplete})
			}()
			<-entered
			done := make(chan error, 1)
			go func() {
				if clear {
					h.CancelPending("s")
					_, e := p.Clear()
					done <- e
				} else {
					h.End("s")
					done <- p.Close()
				}
			}()
			select {
			case e := <-done:
				if e != nil {
					t.Fatal(e)
				}
			case <-time.After(time.Second):
				t.Fatal("lifecycle deadlock")
			}
			if e := <-submitted; e != nil {
				t.Fatal(e)
			}
			if clear {
				p.Close()
			}
		})
	}
}
