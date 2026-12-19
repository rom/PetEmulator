package scores

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"
)

func newStore(t *testing.T, keep int) *Store {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "data", "scores.json"), keep)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func sub(name string, score int64, diff string) Submission {
	return Submission{Name: name, Score: score, Level: 10, Pet: "goat", Difficulty: diff, XP: 1234, DurationSec: 600}
}

func TestSubmitRankAndTrim(t *testing.T) {
	s := newStore(t, 3)
	for i, sc := range []int64{100, 300, 200} {
		rank, _, err := s.Submit(sub(fmt.Sprint("p", i), sc, "normal"))
		if err != nil {
			t.Fatal(err)
		}
		if want := []int{1, 1, 2}[i]; rank != want {
			t.Errorf("submission %d: rank %d, want %d", i, rank, want)
		}
	}
	// tie with 200: older entry keeps the better rank
	rank, table, err := s.Submit(sub("tie", 200, "normal"))
	if err != nil || rank != 3 || len(table) != 3 || table[2].Name != "tie" {
		t.Fatalf("tie: rank %d table %+v err %v", rank, table, err)
	}
	// too low to place
	rank, table, err = s.Submit(sub("low", 50, "normal"))
	if err != nil || rank != 0 || len(table) != 3 {
		t.Fatalf("low: rank %d err %v", rank, err)
	}
	got := s.Table("normal")
	if got[0].Score != 300 || got[0].Date == "" || got[0].Pet != "goat" || got[0].XP != 1234 {
		t.Fatalf("table %+v", got)
	}
	for i := 1; i < len(got); i++ {
		if got[i-1].Score < got[i].Score {
			t.Fatalf("not sorted: %+v", got)
		}
	}
	if s.Table("nope") != nil {
		t.Fatal("unknown difficulty must give nil")
	}
}

func TestDefaultTableSizeIsTen(t *testing.T) {
	s := newStore(t, 10)
	for i := 0; i < 15; i++ {
		if _, _, err := s.Submit(sub(fmt.Sprint("p", i), int64(i), "easy")); err != nil {
			t.Fatal(err)
		}
	}
	if got := s.Table("easy"); len(got) != 10 || got[0].Score != 14 || got[9].Score != 5 {
		t.Fatalf("top 10: %+v", got)
	}
}

func TestPersistence(t *testing.T) {
	s := newStore(t, 10)
	if _, _, err := s.Submit(sub("Alice", 1000, "hard")); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Submit(sub("Bob", 2000, "easy")); err != nil {
		t.Fatal(err)
	}
	st, err := os.Stat(s.Path())
	if err != nil {
		t.Fatal(err)
	}
	if st.Mode().Perm() != 0o600 {
		t.Errorf("file mode %v", st.Mode().Perm())
	}
	if dst, _ := os.Stat(filepath.Dir(s.Path())); dst.Mode().Perm() != 0o700 {
		t.Errorf("dir mode %v", dst.Mode().Perm())
	}
	s2, err := Open(s.Path(), 10)
	if err != nil {
		t.Fatal(err)
	}
	all := s2.All()
	if len(all) != 2 || all[0].Name != "Bob" || all[0].Difficulty != "easy" || all[1].Difficulty != "hard" {
		t.Fatalf("reloaded %+v", all)
	}
	// no temporary files left behind
	files, _ := os.ReadDir(filepath.Dir(s.Path()))
	if len(files) != 1 {
		t.Fatalf("stray files: %v", files)
	}
}

func TestCorruptFile(t *testing.T) {
	p := filepath.Join(t.TempDir(), "scores.json")
	os.WriteFile(p, []byte("{not json"), 0o600)
	if _, err := Open(p, 10); err == nil {
		t.Fatal("corrupt file accepted")
	}
}

func TestAllMergesEveryTable(t *testing.T) {
	s := newStore(t, 2)
	for i, d := range Difficulties {
		for j := 0; j < 3; j++ {
			if _, _, err := s.Submit(sub("x", int64(1000*(i+1)+j), d)); err != nil {
				t.Fatal(err)
			}
		}
	}
	all := s.All()
	if len(all) != 2*len(Difficulties) || all[0].Difficulty != "insane" || all[len(all)-1].Difficulty != "super-easy" {
		t.Fatalf("%+v", all)
	}
	tables := s.Tables()
	if len(tables) != len(Difficulties) || len(tables["hard"]) != 2 {
		t.Fatalf("%+v", tables)
	}
}

func TestPlausibility(t *testing.T) {
	ok := []Submission{
		sub("ok", 60_000*10, "normal"),
		sub("zero", 0, "insane"),
		{Name: "max", Score: 60_000 * 40, Level: 40, Pet: "frog", Difficulty: "super-hard", DurationSec: 200},
	}
	for _, o := range ok {
		if _, err := Check(o); err != nil {
			t.Errorf("valid %+v rejected: %v", o, err)
		}
	}
	mod := func(f func(*Submission)) Submission { x := sub("x", 1, "normal"); f(&x); return x }
	bad := map[string]Submission{
		"score too high": sub("x", 60_000*10+1, "normal"),
		"negative":       sub("x", -1, "normal"),
		"difficulty":     sub("x", 1, "nightmare"),
		"pet":            mod(func(s *Submission) { s.Pet = "dragon" }),
		"no pet":         mod(func(s *Submission) { s.Pet = "" }),
		"level 0":        mod(func(s *Submission) { s.Level = 0 }),
		"level 41":       mod(func(s *Submission) { s.Level = 41; s.DurationSec = 9999 }),
		"too fast":       mod(func(s *Submission) { s.DurationSec = 49.9 }),
		"nan duration":   mod(func(s *Submission) { s.DurationSec = math.NaN() }),
		"huge duration":  mod(func(s *Submission) { s.DurationSec = 1e12 }),
		"xp":             mod(func(s *Submission) { s.XP = -3 }),
		"empty name":     mod(func(s *Submission) { s.Name = " \u200b\t " }),
	}
	s := newStore(t, 10)
	for name, e := range bad {
		if _, _, err := s.Submit(e); err == nil || !IsValidation(err) {
			t.Errorf("%s: accepted or wrong error: %v", name, err)
		}
	}
	if len(s.All()) != 0 {
		t.Fatal("rejected entries stored")
	}
}

func TestSanitizeName(t *testing.T) {
	cases := map[string]string{
		"  Alice  ":                   "Alice",
		"":                            "",
		"   \t\n":                     "",
		"Bob\x00\x07":                 "Bob",
		"a   b\t\tc":                  "a b c",
		"\u202eevil\u202c":            "evil",
		"zero\u200bwidth\u2060":       "zerowidth",
		"abcdefghijklmnopqrstuvwxyz":  "abcdefghijklmnop",
		"Ünïcödé 名前":                  "Ünïcödé 名前",
		"\xff\xfeok":                  "ok",
		"fifteen-chars-x y":           "fifteen-chars-x",
		"\u0301combining":             "combining",
		"<script>alert(1)</script>":   "<script>alert(1)",
		"\U000E0041tag\U000F0000priv": "tagpriv",
	}
	for in, want := range cases {
		if got := SanitizeName(in, 16); got != want {
			t.Errorf("SanitizeName(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestConcurrentSubmit(t *testing.T) {
	s := newStore(t, 10)
	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if _, _, err := s.Submit(sub(fmt.Sprint("p", i), int64(i*10), Difficulties[i%len(Difficulties)])); err != nil {
				t.Error(err)
			}
			_ = s.All()
		}(i)
	}
	wg.Wait()
	b, err := os.ReadFile(s.Path())
	if err != nil {
		t.Fatal(err)
	}
	var f fileFormat
	if err := json.Unmarshal(b, &f); err != nil {
		t.Fatal(err)
	}
	total := 0
	for _, tbl := range f.Tables {
		total += len(tbl)
	}
	if total != 50 {
		t.Fatalf("persisted %d entries, want 50", total)
	}
}

func TestDateIsServerSet(t *testing.T) {
	s := newStore(t, 10)
	s.now = func() time.Time { return time.Date(2026, 1, 2, 3, 4, 5, 0, time.FixedZone("x", 3600)) }
	_, table, err := s.Submit(sub("d", 1, "easy"))
	if err != nil {
		t.Fatal(err)
	}
	if table[0].Date != "2026-01-02T02:04:05Z" {
		t.Fatalf("date %s", table[0].Date)
	}
}
