package server

import (
	"encoding/json"
	"errors"
	"mime"
	"net/http"
	"net/url"
	"strings"

	"github.com/rom/petemulator/internal/config"
	"github.com/rom/petemulator/internal/scores"
)

// clientConfig is the answer of GET /api/config.
type clientConfig struct {
	Title             string   `json:"title"`
	Version           string   `json:"version"`
	DefaultDifficulty string   `json:"defaultDifficulty"`
	Difficulties      []string `json:"difficulties"`
	Pets              []string `json:"pets"`
	DefaultPet        string   `json:"defaultPet"`
	DefaultCamera     string   `json:"defaultCamera"`
	DefaultLanguage   string   `json:"defaultLanguage"`
	Languages         []string `json:"languages"`
	Music             bool     `json:"music"`
	SFX               bool     `json:"sfx"`
	Levels            int      `json:"levels"`
	UnlockedLevel     int      `json:"unlockedLevel"`
	ScoresPerTable    int      `json:"scoresPerTable"`
	ScoreSubmit       bool     `json:"scoreSubmit"` // submitting scores is enabled
	MaxNameLength     int      `json:"maxNameLength"`
}

func (s *Server) handleConfig(w http.ResponseWriter, r *http.Request) {
	c := s.cfg
	writeJSON(w, http.StatusOK, clientConfig{
		Title: c.Title, Version: s.version, DefaultDifficulty: c.DefaultDifficulty,
		Difficulties: config.Difficulties, Pets: config.Pets, DefaultPet: c.DefaultPet,
		DefaultCamera: c.DefaultCamera, DefaultLanguage: c.DefaultLanguage, Languages: config.Languages[1:], Music: c.Music, SFX: c.SFX, Levels: config.MaxLevel,
		UnlockedLevel: c.StartLevelUnlocked, ScoresPerTable: c.ScoresPerTable,
		ScoreSubmit: c.AllowScoreSubmit, MaxNameLength: scores.MaxNameLength,
	})
}

// scoresResponse is the answer of GET /api/scores.
type scoresResponse struct {
	Difficulty string                    `json:"difficulty"`
	Scores     []scores.Entry            `json:"scores"`
	Tables     map[string][]scores.Entry `json:"tables,omitempty"` // only for "all"
}

func (s *Server) handleScores(w http.ResponseWriter, r *http.Request) {
	d := strings.TrimSpace(r.URL.Query().Get("difficulty"))
	if d == "" {
		d = "all"
	}
	resp := scoresResponse{Difficulty: d}
	switch {
	case d == "all":
		resp.Scores = s.store.All()
		resp.Tables = s.store.Tables()
	case config.IsDifficulty(d):
		resp.Scores = s.store.Table(d)
	default:
		writeError(w, http.StatusBadRequest, "unknown difficulty; use all or one of "+strings.Join(config.Difficulties, ", "))
		return
	}
	if resp.Scores == nil {
		resp.Scores = []scores.Entry{}
	}
	writeJSON(w, http.StatusOK, resp)
}

// submission is the body of POST /api/scores. Unknown fields are ignored
// so that newer clients keep working with older servers.
type submission struct {
	Name        string  `json:"name"`
	Score       int64   `json:"score"`
	Level       int     `json:"level"`
	Pet         string  `json:"pet"`
	Difficulty  string  `json:"difficulty"`
	XP          int64   `json:"xp"`
	DurationSec float64 `json:"durationSec"`
}

// submitResponse is the answer of POST /api/scores.
type submitResponse struct {
	Accepted   bool           `json:"accepted"` // the score entered the table
	Rank       int            `json:"rank"`     // 1-based, 0 = not placed
	Difficulty string         `json:"difficulty"`
	Scores     []scores.Entry `json:"scores"` // the difficulty's table
}

func (s *Server) handleSubmit(w http.ResponseWriter, r *http.Request) {
	if !s.cfg.AllowScoreSubmit {
		writeError(w, http.StatusForbidden, "high score submission is disabled")
		return
	}
	if !sameOrigin(r) {
		writeError(w, http.StatusForbidden, "cross-origin request refused")
		return
	}
	if !s.submit.Allow(s.ips.ClientIP(r)) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "too many score submissions; try again in a minute")
		return
	}
	if mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || mt != "application/json" {
		writeError(w, http.StatusUnsupportedMediaType, "Content-Type must be application/json")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, s.cfg.MaxRequestBody)
	var in submission
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(&in); err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			writeError(w, http.StatusRequestEntityTooLarge, "request body too large")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if dec.More() {
		writeError(w, http.StatusBadRequest, "invalid JSON body: trailing data")
		return
	}
	rank, table, err := s.store.Submit(scores.Submission{
		Name: in.Name, Score: in.Score, Level: in.Level, Pet: in.Pet, Difficulty: in.Difficulty,
		XP: in.XP, DurationSec: in.DurationSec,
	})
	if err != nil {
		if scores.IsValidation(err) {
			s.log.Info("score rejected", "ip", s.ips.ClientIP(r), "reason", err.Error())
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		s.log.Error("saving high scores failed", "err", err)
		writeError(w, http.StatusInternalServerError, "could not save the score")
		return
	}
	if rank > 0 {
		e := table[rank-1]
		s.log.Info("new high score", "name", e.Name, "score", e.Score, "difficulty", e.Difficulty,
			"pet", e.Pet, "level", e.Level, "rank", rank, "ip", s.ips.ClientIP(r))
	}
	writeJSON(w, http.StatusOK, submitResponse{
		Accepted: rank > 0, Rank: rank, Difficulty: strings.TrimSpace(in.Difficulty), Scores: table,
	})
}

// sameOrigin rejects cross-site writes. When the browser sends an Origin
// header its host[:port] must equal the Host header (the scheme is not
// compared, so TLS terminating proxies work). Sec-Fetch-Site, when present,
// must not be cross-site. Requests without either header (curl, old
// browsers) are allowed: they cannot be forged by a web page.
func sameOrigin(r *http.Request) bool {
	if sfs := r.Header.Get("Sec-Fetch-Site"); sfs == "cross-site" || sfs == "same-site" {
		return false
	}
	o := r.Header.Get("Origin")
	if o == "" {
		return true
	}
	u, err := url.Parse(o)
	if err != nil || u.Host == "" {
		return false // includes "null" (sandboxed frames, file:// pages)
	}
	return strings.EqualFold(stripDefaultPort(u.Host), stripDefaultPort(r.Host))
}

func stripDefaultPort(h string) string {
	if strings.HasSuffix(h, ":80") {
		return strings.TrimSuffix(h, ":80")
	}
	return strings.TrimSuffix(h, ":443")
}

// --- helpers -----------------------------------------------------------------

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}
