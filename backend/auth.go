package main

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
)

var emailRe = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`)

const sessionTTL = 7 * 24 * time.Hour

type session struct {
	email   string
	expires time.Time
}

// Sessions хранит токены в памяти (после перезапуска сервера нужно войти заново).
type Sessions struct {
	mu   sync.Mutex
	data map[string]session
}

func NewSessions() *Sessions { return &Sessions{data: map[string]session{}} }

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

func (s *Sessions) Create(email string) string {
	token := randomHex(32)
	s.mu.Lock()
	s.data[token] = session{email: email, expires: time.Now().Add(sessionTTL)}
	s.mu.Unlock()
	return token
}

func (s *Sessions) Email(token string) (string, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ss, ok := s.data[token]
	if !ok || time.Now().After(ss.expires) {
		delete(s.data, token)
		return "", false
	}
	return ss.email, true
}

func (s *Sessions) Delete(token string) {
	s.mu.Lock()
	delete(s.data, token)
	s.mu.Unlock()
}

// hashPassword — соль + многократный SHA-256.
// В настоящем проекте используйте bcrypt или argon2 (golang.org/x/crypto).
func hashPassword(password, salt string) string {
	sum := sha256.Sum256([]byte(salt + password))
	for i := 0; i < 100000; i++ {
		sum = sha256.Sum256(append(sum[:], salt...))
	}
	return hex.EncodeToString(sum[:])
}

func checkPassword(u User, password string) bool {
	got := hashPassword(password, u.Salt)
	return subtle.ConstantTimeCompare([]byte(got), []byte(u.Hash)) == 1
}

func bearerToken(r *http.Request) string {
	h := r.Header.Get("Authorization")
	if strings.HasPrefix(h, "Bearer ") {
		return strings.TrimSpace(h[7:])
	}
	return ""
}
