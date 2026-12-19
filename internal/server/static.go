package server

import (
	"bytes"
	"compress/gzip"
	"io/fs"
	"net/http"
	"path"
	"strings"
	"sync"
	"time"
)

// contentTypes maps file extensions to MIME types. The table is built in
// so that responses do not depend on the host's /etc/mime.types (which the
// sandbox hides anyway) and JavaScript modules always get a type browsers
// accept.
var contentTypes = map[string]string{
	".html":        "text/html; charset=utf-8",
	".htm":         "text/html; charset=utf-8",
	".js":          "text/javascript; charset=utf-8",
	".mjs":         "text/javascript; charset=utf-8",
	".css":         "text/css; charset=utf-8",
	".json":        "application/json; charset=utf-8",
	".map":         "application/json; charset=utf-8",
	".webmanifest": "application/manifest+json; charset=utf-8",
	".txt":         "text/plain; charset=utf-8",
	".md":          "text/plain; charset=utf-8",
	".svg":         "image/svg+xml",
	".png":         "image/png",
	".jpg":         "image/jpeg",
	".jpeg":        "image/jpeg",
	".gif":         "image/gif",
	".webp":        "image/webp",
	".avif":        "image/avif",
	".ico":         "image/x-icon",
	".bmp":         "image/bmp",
	".woff":        "font/woff",
	".woff2":       "font/woff2",
	".ttf":         "font/ttf",
	".otf":         "font/otf",
	".wasm":        "application/wasm",
	".ogg":         "audio/ogg",
	".oga":         "audio/ogg",
	".opus":        "audio/ogg",
	".mp3":         "audio/mpeg",
	".wav":         "audio/wav",
	".flac":        "audio/flac",
	".m4a":         "audio/mp4",
	".mid":         "audio/midi",
	".midi":        "audio/midi",
	".mp4":         "video/mp4",
	".webm":        "video/webm",
	".bin":         "application/octet-stream",
	".dat":         "application/octet-stream",
}

// ContentType returns the MIME type for a file name ("" if unknown).
func ContentType(name string) string {
	return contentTypes[strings.ToLower(path.Ext(name))]
}

// compressible lists the extensions worth gzipping.
var compressible = map[string]bool{
	".html": true, ".htm": true, ".js": true, ".mjs": true, ".css": true, ".json": true, ".map": true,
	".webmanifest": true, ".txt": true, ".md": true, ".svg": true, ".wasm": true, ".ico": true, ".bmp": true,
	".wav": true, ".mid": true, ".midi": true, ".ttf": true, ".otf": true,
}

// maxGzipSize bounds the files compressed into the in-memory cache.
const maxGzipSize = 16 << 20

// gzipEntry is a cached compressed file.
type gzipEntry struct {
	modTime time.Time
	size    int64
	data    []byte
}

// gzipCache holds compressed copies of static files, keyed by name and
// invalidated when the file's size or modification time changes (which
// only happens with -static-dir).
type gzipCache struct {
	mu sync.Mutex
	m  map[string]*gzipEntry
}

func (c *gzipCache) get(fsys fs.FS, name string, st fs.FileInfo) ([]byte, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if e, ok := c.m[name]; ok && e.size == st.Size() && e.modTime.Equal(st.ModTime()) {
		return e.data, nil
	}
	raw, err := fs.ReadFile(fsys, name)
	if err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	zw, _ := gzip.NewWriterLevel(&buf, gzip.BestCompression)
	if _, err := zw.Write(raw); err != nil {
		return nil, err
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	if c.m == nil {
		c.m = map[string]*gzipEntry{}
	}
	c.m[name] = &gzipEntry{modTime: st.ModTime(), size: st.Size(), data: buf.Bytes()}
	return buf.Bytes(), nil
}

// acceptsGzip reports whether the request's Accept-Encoding allows gzip.
func acceptsGzip(r *http.Request) bool {
	for _, part := range strings.Split(r.Header.Get("Accept-Encoding"), ",") {
		enc, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		if strings.EqualFold(strings.TrimSpace(enc), "gzip") {
			params = strings.ReplaceAll(strings.TrimSpace(params), " ", "")
			return params != "q=0" && params != "q=0.0" && params != "q=0.00" && params != "q=0.000"
		}
	}
	return false
}

// cacheControl returns the Cache-Control value for a client file:
// index.html is always revalidated, the third party vendor/ files rarely
// change and may be cached for a day, everything else for five minutes.
func cacheControl(name string) string {
	switch {
	case path.Base(name) == "index.html" || strings.HasSuffix(name, ".webmanifest"):
		return "no-cache"
	case strings.HasPrefix(name, "vendor/"):
		return "public, max-age=86400"
	default:
		return "public, max-age=300"
	}
}

// staticHandler serves the browser client. Directory listings are never
// produced; compressible files are sent gzipped when the client accepts
// it.
func (s *Server) staticHandler() http.Handler {
	files := http.FileServerFS(s.static)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		p := path.Clean("/" + r.URL.Path)
		name := strings.TrimPrefix(p, "/")
		if p == "/" {
			name = "index.html"
		} else if strings.HasSuffix(r.URL.Path, "/") || hasHiddenSegment(name) {
			http.NotFound(w, r)
			return
		}
		st, err := fs.Stat(s.static, name)
		if err != nil || st.IsDir() {
			http.NotFound(w, r)
			return
		}
		h := w.Header()
		h.Set("Cache-Control", cacheControl(name))
		ct := ContentType(name)
		if ct != "" {
			h.Set("Content-Type", ct)
		}
		ext := strings.ToLower(path.Ext(name))
		if s.cfg.Gzip && compressible[ext] && st.Size() >= 512 && st.Size() <= maxGzipSize {
			h.Add("Vary", "Accept-Encoding")
			if acceptsGzip(r) && r.Header.Get("Range") == "" {
				data, err := s.gz.get(s.static, name, st)
				if err == nil {
					if ct == "" {
						h.Set("Content-Type", "application/octet-stream")
					}
					h.Set("Content-Encoding", "gzip")
					http.ServeContent(w, r, name, st.ModTime(), bytes.NewReader(data))
					return
				}
				s.log.Warn("gzip failed", "file", name, "err", err)
			}
		}
		if p == "/index.html" {
			// FileServer redirects /index.html to /; serve it directly.
			r2 := r.Clone(r.Context())
			r2.URL.Path = "/"
			files.ServeHTTP(w, r2)
			return
		}
		files.ServeHTTP(w, r)
	})
}

// hasHiddenSegment reports whether a path has a component starting with a
// dot (".git", ".env", editor swap files of a -static-dir).
func hasHiddenSegment(name string) bool {
	for _, seg := range strings.Split(name, "/") {
		if strings.HasPrefix(seg, ".") {
			return true
		}
	}
	return false
}
