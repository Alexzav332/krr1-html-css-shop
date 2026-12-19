package main

import (
	"log"
	"net/http"
	"os"
	"time"
)

// statusWriter запоминает код ответа для лога.
type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

func logging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(sw, r)
		log.Printf("%s %s (%dms)", r.Method, r.URL.Path, time.Since(start).Milliseconds())
	})
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "SAMEORIGIN")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r)
	})
}

func main() {
	store, err := NewStore("data")
	if err != nil {
		log.Fatalf("не удалось открыть хранилище: %v", err)
	}
	store.PromoteAdmin(adminEmail())
	srv := &Server{store: store, sessions: NewSessions()}

	mux := http.NewServeMux()
	srv.routes(mux)

	// фронтенд лежит на уровень выше папки backend
	frontend := os.Getenv("FRONTEND_DIR")
	if frontend == "" {
		frontend = ".."
	}
	// служебные файлы (users.json, исходники Go) наружу не отдаём
	mux.HandleFunc("/backend/", http.NotFound)
	mux.Handle("/", http.FileServer(http.Dir(frontend)))

	addr := ":8080"
	if p := os.Getenv("PORT"); p != "" {
		addr = ":" + p
	}
	log.Printf("сервер запущен: http://localhost%s (фронтенд: %s)", addr, frontend)
	log.Fatal(http.ListenAndServe(addr, logging(securityHeaders(mux))))
}
