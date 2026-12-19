// Package scores keeps the persistent high score tables of PetEmulator:
// one table per difficulty, each holding the best N entries.
//
// The tables are stored as JSON in DATA_DIR/scores.json. Every change is
// written atomically (temporary file, fsync, rename, fsync of the
// directory), so a crash never leaves a truncated file behind.
package scores

import (
	"cmp"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

// Difficulties are the table names, easiest first.
var Difficulties = []string{"super-easy", "easy", "normal", "hard", "super-hard", "insane"}

// Pets are the playable animals.
var Pets = []string{"goat", "sheep", "cat", "kitten", "dog", "puppy", "frog"}

// MaxLevel is the last level (the megaboss).
const MaxLevel = 40

// Plausibility limits.
const (
	// PointsPerLevel is the most points a run can plausibly have collected
	// per level reached.
	PointsPerLevel = 60_000
	// MinSecondsPerLevel is the shortest plausible play time per level
	// reached (durationSec >= level * MinSecondsPerLevel).
	MinSecondsPerLevel = 5
	// MaxDurationSec is the longest accepted play time (100 hours).
	MaxDurationSec = 100 * 3600
	// MaxXP bounds the experience points.
	MaxXP = 100_000_000
	// MaxNameLength is the maximum player name length in characters.
	MaxNameLength = 16
)

// Entry is one high score.
type Entry struct {
	Name       string `json:"name"`
	Score      int64  `json:"score"`
	Level      int    `json:"level"`
	Pet        string `json:"pet"`
	Difficulty string `json:"difficulty"`
	XP         int64  `json:"xp"`
	Date       string `json:"date"` // RFC 3339, UTC, set by the server
}

// Submission is a score as sent by the client.
type Submission struct {
	Name        string
	Score       int64
	Level       int
	Pet         string
	Difficulty  string
	XP          int64
	DurationSec float64
}

// ValidationError marks a submission that was rejected as invalid or
// implausible (as opposed to an I/O failure).
type ValidationError struct{ Msg string }

func (e *ValidationError) Error() string { return e.Msg }

func invalid(format string, a ...any) error {
	return &ValidationError{Msg: fmt.Sprintf(format, a...)}
}

// IsValidation reports whether err is a ValidationError.
func IsValidation(err error) bool {
	var v *ValidationError
	return errors.As(err, &v)
}

// Store is a concurrency safe, persistent set of high score tables.
type Store struct {
	mu     sync.RWMutex
	path   string
	keep   int
	tables map[string][]Entry
	now    func() time.Time
}

// fileFormat is the on-disk representation.
type fileFormat struct {
	Version int                `json:"version"`
	Tables  map[string][]Entry `json:"tables"`
}

// Open loads the store from path (a missing file is an empty store). keep
// is the table size (the "top N").
func Open(path string, keep int) (*Store, error) {
	if keep < 1 {
		return nil, errors.New("scores: table size must be at least 1")
	}
	s := &Store{path: path, keep: keep, tables: map[string][]Entry{}, now: time.Now}
	for _, d := range Difficulties {
		s.tables[d] = []Entry{}
	}
	b, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return s, nil
	}
	if err != nil {
		return nil, fmt.Errorf("scores: %w", err)
	}
	var f fileFormat
	if err := json.Unmarshal(b, &f); err != nil {
		return nil, fmt.Errorf("scores: %s is corrupt (%v); move it away to start with empty tables", path, err)
	}
	for d, list := range f.Tables {
		if _, ok := s.tables[d]; !ok {
			continue // unknown difficulty: dropped
		}
		var clean []Entry
		for _, e := range list {
			e.Difficulty = d
			e.Name = SanitizeName(e.Name, MaxNameLength)
			if e.Name == "" || e.Score < 0 {
				continue
			}
			clean = append(clean, e)
		}
		sortEntries(clean)
		if len(clean) > keep {
			clean = clean[:keep]
		}
		s.tables[d] = clean
	}
	return s, nil
}

// CheckWritable verifies that the store's directory accepts new files, so
// that permission problems show at startup rather than at the first high
// score.
func (s *Store) CheckWritable() error {
	probe := filepath.Join(filepath.Dir(s.path), ".write-test")
	if err := WriteFileAtomic(probe, []byte("ok\n"), 0o600); err != nil {
		return fmt.Errorf("scores: data directory not writable: %w", err)
	}
	return os.Remove(probe)
}

// Path returns the file the store persists to.
func (s *Store) Path() string { return s.path }

// Table returns a copy of the table of one difficulty (nil for an unknown
// difficulty).
func (s *Store) Table(difficulty string) []Entry {
	s.mu.RLock()
	defer s.mu.RUnlock()
	t, ok := s.tables[difficulty]
	if !ok {
		return nil
	}
	return slices.Clone(t)
}

// All returns the entries of every table merged, best first.
func (s *Store) All() []Entry {
	s.mu.RLock()
	defer s.mu.RUnlock()
	all := []Entry{}
	for _, d := range Difficulties {
		all = append(all, s.tables[d]...)
	}
	sortEntries(all)
	return all
}

// Tables returns a copy of every table, keyed by difficulty.
func (s *Store) Tables() map[string][]Entry {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make(map[string][]Entry, len(s.tables))
	for d, t := range s.tables {
		out[d] = slices.Clone(t)
	}
	return out
}

// Submit validates sub, stamps it with the current date and inserts it
// into its difficulty's table. It returns the 1-based rank in that table
// (0 when the score did not make the table) and a copy of the updated
// table. Invalid submissions return a *ValidationError.
func (s *Store) Submit(sub Submission) (rank int, table []Entry, err error) {
	e, err := Check(sub)
	if err != nil {
		return 0, nil, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	e.Date = s.now().UTC().Format(time.RFC3339)
	old := s.tables[e.Difficulty]

	// Position after every entry with a score >= ours: on ties the older
	// entry keeps its place.
	pos, _ := slices.BinarySearchFunc(old, e.Score, func(x Entry, score int64) int {
		if x.Score >= score {
			return -1
		}
		return 1
	})
	if pos >= s.keep {
		return 0, slices.Clone(old), nil
	}
	next := slices.Insert(slices.Clone(old), pos, e)
	if len(next) > s.keep {
		next = next[:s.keep]
	}
	s.tables[e.Difficulty] = next
	if err := s.saveLocked(); err != nil {
		s.tables[e.Difficulty] = old
		return 0, nil, err
	}
	return pos + 1, slices.Clone(next), nil
}

// Check sanitises the name of a submission, checks it for plausibility
// and returns the entry to store (without date).
func Check(sub Submission) (Entry, error) {
	e := Entry{
		Name: SanitizeName(sub.Name, MaxNameLength), Score: sub.Score, Level: sub.Level,
		Pet: strings.TrimSpace(sub.Pet), Difficulty: strings.TrimSpace(sub.Difficulty), XP: sub.XP,
	}
	if e.Name == "" {
		return e, invalid("name must contain 1-%d visible characters", MaxNameLength)
	}
	if !slices.Contains(Difficulties, e.Difficulty) {
		return e, invalid("unknown difficulty %q (valid: %s)", e.Difficulty, strings.Join(Difficulties, ", "))
	}
	if !slices.Contains(Pets, e.Pet) {
		return e, invalid("unknown pet %q (valid: %s)", e.Pet, strings.Join(Pets, ", "))
	}
	if e.Level < 1 || e.Level > MaxLevel {
		return e, invalid("level must be between 1 and %d", MaxLevel)
	}
	if e.Score < 0 {
		return e, invalid("score must not be negative")
	}
	if limit := int64(PointsPerLevel) * int64(e.Level); e.Score > limit {
		return e, invalid("score %d is implausible for level %d (max %d)", e.Score, e.Level, limit)
	}
	if e.XP < 0 || e.XP > MaxXP {
		return e, invalid("xp out of range")
	}
	d := sub.DurationSec
	if d != d || d < 0 || d > MaxDurationSec { // d != d: NaN
		return e, invalid("durationSec out of range")
	}
	if minT := float64(MinSecondsPerLevel * e.Level); d < minT {
		return e, invalid("reaching level %d takes at least %.0f seconds", e.Level, minT)
	}
	return e, nil
}

// sortEntries orders by score (descending), then by date (older first).
func sortEntries(list []Entry) {
	slices.SortStableFunc(list, func(a, b Entry) int {
		if c := cmp.Compare(b.Score, a.Score); c != 0 {
			return c
		}
		return cmp.Compare(a.Date, b.Date)
	})
}

// saveLocked writes the tables atomically. s.mu must be held.
func (s *Store) saveLocked() error {
	b, err := json.MarshalIndent(fileFormat{Version: 1, Tables: s.tables}, "", "  ")
	if err != nil {
		return err
	}
	return WriteFileAtomic(s.path, append(b, '\n'), 0o600)
}

// WriteFileAtomic replaces path with data: it writes a temporary file in the
// same directory (created with mode 0700 if missing), syncs it, renames it
// over path and syncs the directory.
func WriteFileAtomic(path string, data []byte, perm os.FileMode) (err error) {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, "."+filepath.Base(path)+".tmp-*")
	if err != nil {
		return err
	}
	tmp := f.Name()
	defer func() {
		if err != nil {
			f.Close()
			os.Remove(tmp)
		}
	}()
	if err = f.Chmod(perm); err != nil {
		return err
	}
	if _, err = f.Write(data); err != nil {
		return err
	}
	if err = f.Sync(); err != nil {
		return err
	}
	if err = f.Close(); err != nil {
		return err
	}
	if err = os.Rename(tmp, path); err != nil {
		return err
	}
	if d, derr := os.Open(dir); derr == nil {
		_ = d.Sync() // best effort: not every file system supports it
		d.Close()
	}
	return nil
}

// SanitizeName cleans a player name: control, format (including bidi
// overrides and zero width characters), private use and unassigned
// characters are removed, white space runs collapse to one space, the
// result is trimmed and cut to max characters. The result may be empty.
func SanitizeName(name string, max int) string {
	if !utf8.ValidString(name) {
		name = strings.ToValidUTF8(name, "")
	}
	var b strings.Builder
	space := false
	n := 0
	for _, r := range name {
		if unicode.IsSpace(r) {
			space = b.Len() > 0
			continue
		}
		if !unicode.IsGraphic(r) || unicode.Is(unicode.Cf, r) || unicode.Is(unicode.Co, r) ||
			unicode.Is(unicode.Mn, r) && n == 0 {
			continue
		}
		if space {
			if n+1 >= max {
				break
			}
			b.WriteByte(' ')
			n++
			space = false
		}
		if n >= max {
			break
		}
		b.WriteRune(r)
		n++
	}
	return strings.TrimSpace(b.String())
}
