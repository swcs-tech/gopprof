package server

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestLocalBoundary(t *testing.T) {
	h, err := Handler(Config{})
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		name, host, origin, header, body string
		status                           int
	}{
		{"remote host", "attacker.example", "", "1", "{}", 403},
		{"remote origin", "127.0.0.1:7070", "https://attacker.example", "1", "{}", 403},
		{"missing header", "127.0.0.1:7070", "", "", "{}", 403},
		{"unknown JSON field", "127.0.0.1:7070", "", "1", `{"injected":true}`, 400},
		{"trailing JSON", "127.0.0.1:7070", "", "1", `{} {}`, 400},
	} {
		t.Run(test.name, func(t *testing.T) {
			req := httptest.NewRequest("POST", "http://"+test.host+"/api/run", strings.NewReader(test.body))
			req.Header.Set("Origin", test.origin)
			req.Header.Set("X-Gofunc-Local", test.header)
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			h.ServeHTTP(w, req)
			if w.Code != test.status {
				t.Fatalf("status=%d, want %d", w.Code, test.status)
			}
		})
	}
}
func TestHostedBoundary(t *testing.T) {
	if _, err := Handler(Config{Hosted: true}); err == nil {
		t.Fatal("unconfigured hosted runner accepted")
	}
	h, err := Handler(Config{Hosted: true, Token: "test-invitation-token-long-enough", AllowedOrigin: "https://lab.example", Image: "test"})
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		name, token, body string
		status            int
	}{
		{"unauthenticated", "", `{}`, 401},
		{"source injection", "test-invitation-token-long-enough", `{"lab":"worker-pool","source":"package main"}`, 400},
		{"unknown parameter", "test-invitation-token-long-enough", `{"lab":"worker-pool","params":{"shell":1}}`, 400},
	} {
		t.Run(test.name, func(t *testing.T) {
			req := httptest.NewRequest("POST", "http://localhost/api/run", strings.NewReader(test.body))
			req.Header.Set("Authorization", "Bearer "+test.token)
			req.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			h.ServeHTTP(w, req)
			if w.Code != test.status {
				t.Fatalf("status=%d body=%s", w.Code, w.Body.String())
			}
		})
	}
}

func TestLocalPairingConfig(t *testing.T) {
	for _, origin := range []string{"", "http://lab.example", "https://lab.example/", "https://lab.example/path", "https://user@lab.example", "https://*.vercel.app", "https://lab.example?token=1"} {
		if _, err := Handler(Config{Token: "test-pairing-token-long-enough", AllowedOrigin: origin}); err == nil {
			t.Errorf("accepted origin %q", origin)
		}
	}
	if _, err := Handler(Config{AllowedOrigin: "https://lab.example", Token: "short"}); err == nil {
		t.Fatal("accepted short token")
	}
}

func TestLocalPairingBoundary(t *testing.T) {
	const token = "test-pairing-token-long-enough"
	const origin = "https://lab.example"
	h, err := Handler(Config{Token: token, AllowedOrigin: origin})
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name, method, host, origin, auth string
		want                             int
	}{
		{"paired health", "GET", "127.0.0.1:7070", origin, "Bearer " + token, 200},
		{"missing token", "GET", "127.0.0.1:7070", origin, "", 401},
		{"wrong token", "GET", "127.0.0.1:7070", origin, "Bearer incorrect", 401},
		{"missing bearer", "GET", "127.0.0.1:7070", origin, token, 401},
		{"foreign origin", "GET", "127.0.0.1:7070", "https://evil.example", "Bearer " + token, 403},
		{"DNS rebinding", "GET", "evil.example", origin, "Bearer " + token, 403},
		{"preflight", "OPTIONS", "127.0.0.1:7070", origin, "", 204},
		{"foreign preflight", "OPTIONS", "127.0.0.1:7070", "https://evil.example", "", 403},
		{"originless preflight", "OPTIONS", "127.0.0.1:7070", "", "", 403},
		{"CLI auth", "GET", "127.0.0.1:7070", "", "Bearer " + token, 200},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest(tc.method, "http://"+tc.host+"/api/health", nil)
			r.Header.Set("Origin", tc.origin)
			r.Header.Set("Authorization", tc.auth)
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != tc.want {
				t.Fatalf("status %d, want %d: %s", w.Code, tc.want, w.Body.String())
			}
			if tc.want == 204 && (w.Header().Get("Access-Control-Allow-Origin") != origin || w.Header().Get("Access-Control-Allow-Private-Network") != "true") {
				t.Fatal("missing preflight permissions")
			}
			if tc.origin != origin && w.Header().Get("Access-Control-Allow-Origin") != "" {
				t.Fatal("foreign origin received CORS permission")
			}
		})
	}
}

func TestBrowserRoutes(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte("<html>gofunc</html>"), 0600); err != nil {
		t.Fatal(err)
	}
	h, err := Handler(Config{StaticDir: dir})
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		method, path string
		status       int
		app          bool
	}{
		{"GET", "/", 200, true},
		{"GET", "/inside", 200, true},
		{"GET", "/local", 200, true},
		{"GET", "/footer", 200, true},
		{"GET", "/inside/missing", 404, false},
		{"GET", "/lab", 200, true},
		{"GET", "/lab/", 200, true},
		{"GET", "/lab/profiles", 200, true},
		{"HEAD", "/lab/challenges", 200, false},
		{"GET", "/api/health", 200, false},
		{"GET", "/api/missing", 404, false},
		{"GET", "/assets/missing.js", 404, false},
		{"GET", "/trace.wasm", 404, false},
	} {
		t.Run(tc.method+tc.path, func(t *testing.T) {
			w := httptest.NewRecorder()
			h.ServeHTTP(w, httptest.NewRequest(tc.method, "http://127.0.0.1"+tc.path, nil))
			if w.Code != tc.status {
				t.Fatalf("status=%d, want %d", w.Code, tc.status)
			}
			if strings.Contains(w.Body.String(), "<html>") != tc.app {
				t.Fatalf("unexpected app fallback: %s", w.Body.String())
			}
		})
	}
}
