package comautomation

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"time"

	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/models"
)

// A Log reference remains live across SetFilter and new capture snapshots.
// Enumeration and individual entries remain immutable, bounded snapshots.
type liveLog struct{ controller *Controller }

func (liveLog) Members() []string {
	return []string{"Count", "Item", "_NewEnum", "FilteredCount", "FilteredItem"}
}
func (l liveLog) Invoke(ctx context.Context, name string, args []any, put bool) (any, error) {
	value, err := l.controller.Invoke(ctx, "__snapshot", nil, false)
	if err != nil {
		return nil, err
	}
	return value.(Object).Invoke(ctx, name, args, put)
}

type logEvent struct {
	ID    string
	New   bool
	Entry Object
}
type eventCursor struct {
	Source      string
	Seen        map[string][32]byte
	Receiving   map[string][32]byte
	RefreshedAt time.Time
}

const progressRefreshInterval = 400 * time.Millisecond

type firstProgress struct {
	id         string
	generation uint64
	admittedAt time.Time
}

// A durable writer can remember an earlier callback while a COM lifecycle
// command holds the controller lock and waits for the writer to drain.
func (c *Controller) rememberAdmission(session string, generation uint64, id string) {
	key := fmt.Sprintf("%s:%d:%s", session, generation, id)
	c.preMu.Lock()
	defer c.preMu.Unlock()
	if c.preNotified[key] {
		return
	}
	if c.preNotified == nil {
		c.preNotified = map[string]bool{}
	}
	if len(c.preOrder) >= 100064 {
		delete(c.preNotified, c.preOrder[0])
		c.preOrder = c.preOrder[1:]
	}
	c.preOrder = append(c.preOrder, key)
	c.preNotified[key] = true
}

func (c *Controller) resetAdmissionHistory() {
	c.preMu.Lock()
	defer c.preMu.Unlock()
	c.preNotified = nil
	c.preOrder = nil
	c.firstProgress = firstProgress{}
}

// A refresh describes the first admitted request only while it is in flight.
// It neither extends that request's lifetime nor replays its completion.
func (c *Controller) refreshProgress(cursor *eventCursor, now time.Time) (logEvent, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	first := c.firstProgress
	// The STA may handle a posted tick late. Leave room for ordinary timer
	// jitter while preventing two closely spaced periodic refreshes.
	const minimumInterval = 3 * progressRefreshInterval / 4
	if c.responseProgress == nil || c.loaded != "" || c.sessionID == "" || first.id == "" ||
		now.Sub(first.admittedAt) < minimumInterval || now.Sub(cursor.RefreshedAt) < minimumInterval {
		return logEvent{}, false
	}
	rows, active := c.responseProgress(capture.SessionID(c.sessionID), first.generation, first.id)
	if !active || len(rows) != 1 || rows[0].ID != first.id {
		return logEvent{}, false
	}
	row := rows[0]
	if row.State != models.TxRequestSent && row.State != models.TxReceiving {
		return logEvent{}, false
	}
	cursor.RefreshedAt = now
	if row.State == models.TxReceiving {
		if raw, err := json.Marshal(row); err == nil {
			if cursor.Receiving == nil {
				cursor.Receiving = make(map[string][32]byte)
			}
			cursor.Receiving[row.ID] = sha256.Sum256(raw)
		}
	}
	return logEvent{ID: row.ID, Entry: c.eventEntry(row)}, true
}

// eventEntry is called with c.mu held. V7 uses -1 while status is unknown.
func (c *Controller) eventEntry(row models.CaptureTransaction) Object {
	entry := entryObject(row, false).(Typed)
	properties := entry.Object.(Properties)
	properties["IsFiltered"] = c.filter.matches(row)
	if row.State == models.TxRequestSent && row.StatusCode == 0 {
		properties["HTTPStatusCode"] = int32(-1)
	}
	return entry
}

// Poll events describe committed rows and response changes for admitted
// requests. The admission adapter sends new-entry callbacks before storage.
// Prime an Advise subscription without replaying pre-existing rows.
func (c *Controller) pollEvents(ctx context.Context, cursor *eventCursor, prime bool) ([]logEvent, error) {
	if _, err := c.Invoke(ctx, "__snapshot", nil, false); err != nil {
		return nil, err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	source := fmt.Sprintf("%s:%d", c.snapshotSource, c.eventEpoch)
	if cursor.Source != source {
		cursor.Seen = nil
		cursor.Receiving = nil
		cursor.Source = source
	}
	next := make(map[string][32]byte, len(c.lastRows))
	out := []logEvent{}
	for _, row := range c.lastRows {
		data, err := json.Marshal(row)
		if err != nil {
			return nil, err
		}
		fingerprint := sha256.Sum256(data)
		next[row.ID] = fingerprint
		before, exists := cursor.Seen[row.ID]
		if prime || (exists && before == fingerprint) {
			continue
		}
		key := fmt.Sprintf("%s:%d:%s", c.sessionID, row.Generation, row.ID)
		c.preMu.Lock()
		priorAdmission := c.preNotified[key]
		c.preMu.Unlock()

		out = append(out, logEvent{row.ID, !exists && !priorAdmission, c.eventEntry(row)})
	}
	cursor.Seen = next
	if c.responseProgress == nil || c.loaded != "" || c.sessionID == "" {
		return out, nil
	}
	progress, active := c.responseProgress(capture.SessionID(c.sessionID), c.snapshotGeneration, "")
	if !active {
		return out, nil
	}
	if len(progress) == 0 {
		cursor.Receiving = nil
		return out, nil
	}
	receiving := make(map[string][32]byte, len(progress))
	for _, row := range progress {
		if _, committed := next[row.ID]; committed {
			continue
		}
		raw, err := json.Marshal(row)
		if err != nil {
			continue
		}
		fingerprint := sha256.Sum256(raw)
		receiving[row.ID] = fingerprint
		if prime || cursor.Receiving[row.ID] == fingerprint {
			continue
		}
		if row.ID == c.firstProgress.id && row.Generation == c.firstProgress.generation {
			cursor.RefreshedAt = time.Now()
		}
		out = append(out, logEvent{ID: row.ID, Entry: c.eventEntry(row)})
	}
	cursor.Receiving = receiving
	return out, nil
}
func (c *Controller) discardEntry(id, source string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if source != fmt.Sprintf("%s:%d", c.snapshotSource, c.eventEpoch) {
		return
	}
	for _, row := range c.lastRows {
		if row.ID == id {
			if c.omittedIDs == nil {
				c.omittedIDs = map[string]bool{}
			}
			c.omittedIDs[id] = true
			c.cachedLog = nil
			return
		}
	}
}
