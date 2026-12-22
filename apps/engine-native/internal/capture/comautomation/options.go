package comautomation

import (
	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/capture/admission"
	"github.com/aurakimjh/archscope/apps/engine-native/internal/models"
)

// Options only connect trusted in-process desktop services. They are not RPC
// parameters and cannot disable the engine's independent capture/privacy gates.
type Option func(*Server)

func WithAdmission(hub *admission.Hub) Option { return func(s *Server) { setAdmissionHub(s, hub) } }

type responseProgress func(capture.SessionID, uint64, string) ([]models.CaptureTransaction, bool)

// WithResponseProgress connects the redacted, in-flight view of a capture.
func WithResponseProgress(read func(capture.SessionID, uint64, string) ([]models.CaptureTransaction, bool)) Option {
	return func(s *Server) { setResponseProgress(s, read) }
}
