package server

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/atharvamhaske/gofunc/internal/labs"
)

type RunRequest struct {
	experiment.Request
	Lab     string         `json:"lab,omitempty"`
	Variant string         `json:"variant,omitempty"`
	Params  map[string]int `json:"params,omitempty"`
}
type Config struct {
	StaticDir     string
	Hosted        bool
	Token         string
	AllowedOrigin string
	Image         string
}

func Execute(ctx context.Context, req RunRequest) (*experiment.Report, error) {
	if req.Lab != "" {
		if req.Source != "" || req.Dir != "" {
			return nil, errors.New("lab cannot be combined with source or directory")
		}
		source, err := labs.Source(req.Lab, req.Variant, req.Params)
		if err != nil {
			return nil, err
		}
		req.Source = source
	}
	return experiment.Run(ctx, req.Request)
}

func Handler(cfg Config) (http.Handler, error) {
	if cfg.Hosted && (len(cfg.Token) < 24 || cfg.AllowedOrigin == "" || cfg.Image == "") {
		return nil, errors.New("hosted mode requires a 24+ character token, exact allowed origin, and a sandbox image")
	}
	paired := !cfg.Hosted && (cfg.Token != "" || cfg.AllowedOrigin != "")
	if paired {
		u, err := url.Parse(cfg.AllowedOrigin)
		if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" || u.Opaque != "" || strings.Contains(u.Host, "*") || len(cfg.Token) < 24 {
			return nil, errors.New("local pairing requires an exact HTTPS origin without a path and a 24+ character token")
		}
	}
	mux := http.NewServeMux()
	slots := make(chan struct{}, 1)
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]any{"ok": true, "hosted": cfg.Hosted})
	})
	mux.HandleFunc("GET /api/labs", func(w http.ResponseWriter, r *http.Request) {
		all, err := labs.All()
		if err != nil {
			writeError(w, 500, err)
			return
		}
		writeJSON(w, 200, all)
	})
	mux.HandleFunc("POST /api/run", func(w http.ResponseWriter, r *http.Request) {
		select {
		case slots <- struct{}{}:
			defer func() { <-slots }()
		default:
			writeError(w, 429, errors.New("an experiment is already running; try again after it finishes"))
			return
		}
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			writeError(w, 415, errors.New("application/json required"))
			return
		}
		var req RunRequest
		decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 512<<10))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&req); err != nil {
			writeError(w, 400, err)
			return
		}
		var extra any
		if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
			writeError(w, 400, errors.New("expected one JSON object"))
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Minute)
		defer cancel()
		var report *experiment.Report
		var err error
		if cfg.Hosted {
			report, err = runHosted(ctx, cfg, req)
		} else {
			report, err = Execute(ctx, req)
		}
		if err != nil {
			writeError(w, 400, err)
			return
		}
		writeJSON(w, 200, report)
	})
	if cfg.StaticDir != "" {
		serveApp := func(w http.ResponseWriter, r *http.Request) {
			http.ServeFile(w, r, filepath.Join(cfg.StaticDir, "index.html"))
		}
		for _, path := range []string{"/inside", "/local", "/footer"} {
			mux.HandleFunc("GET "+path, serveApp)
		}
		mux.HandleFunc("GET /lab", serveApp)
		mux.HandleFunc("GET /lab/{$}", serveApp)
		mux.HandleFunc("GET /lab/{view}", serveApp)
		mux.Handle("/", http.FileServer(http.Dir(cfg.StaticDir)))
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Cache-Control", "no-store")
		if strings.HasPrefix(r.URL.Path, "/api/") {
			origin := r.Header.Get("Origin")
			if cfg.Hosted {
				if origin != "" && origin != cfg.AllowedOrigin {
					writeError(w, 403, errors.New("origin rejected"))
					return
				}
				if origin == cfg.AllowedOrigin {
					w.Header().Set("Access-Control-Allow-Origin", origin)
					w.Header().Set("Vary", "Origin")
					w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
					w.Header().Set("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
				}
				if r.Method == http.MethodOptions {
					w.WriteHeader(204)
					return
				}
				provided := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
				if r.URL.Path != "/api/health" && subtle.ConstantTimeCompare([]byte(provided), []byte(cfg.Token)) != 1 {
					writeError(w, 401, errors.New("invitation token required"))
					return
				}
			} else {
				host := r.Host
				if h, _, err := net.SplitHostPort(host); err == nil {
					host = h
				}
				if !loopback(host) {
					writeError(w, 403, errors.New("local API requires a loopback host"))
					return
				}
				if paired {
					if origin != "" && origin != cfg.AllowedOrigin {
						writeError(w, 403, errors.New("origin rejected"))
						return
					}
					if origin == cfg.AllowedOrigin {
						w.Header().Set("Access-Control-Allow-Origin", origin)
						w.Header().Set("Vary", "Origin")
						w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Gofunc-Local")
						w.Header().Set("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
						w.Header().Set("Access-Control-Allow-Private-Network", "true")
					}
					if r.Method == http.MethodOptions {
						if origin == "" {
							writeError(w, 403, errors.New("preflight requires the paired origin"))
							return
						}
						w.WriteHeader(http.StatusNoContent)
						return
					}
					provided, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
					if !ok || subtle.ConstantTimeCompare([]byte(provided), []byte(cfg.Token)) != 1 {
						writeError(w, 401, errors.New("local pairing token required"))
						return
					}
				} else if origin != "" {
					u, err := url.Parse(origin)
					if err != nil || !loopback(u.Hostname()) {
						writeError(w, 403, errors.New("origin rejected"))
						return
					}
				}
				if r.Method == http.MethodPost && r.Header.Get("X-Gofunc-Local") != "1" {
					writeError(w, 403, errors.New("local request header required"))
					return
				}
			}
		}
		mux.ServeHTTP(w, r)
	}), nil
}
func loopback(host string) bool { return host == "localhost" || host == "127.0.0.1" || host == "::1" }
func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func writeError(w http.ResponseWriter, status int, err error) {
	writeJSON(w, status, map[string]string{"error": fmt.Sprint(err)})
}
