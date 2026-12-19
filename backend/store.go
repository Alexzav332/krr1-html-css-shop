package main

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Property — объект недвижимости (читается из data/properties.json).
type Property struct {
	ID          string   `json:"id"`
	Category    string   `json:"category"`
	Title       string   `json:"title"`
	District    string   `json:"district"`
	Address     string   `json:"address"`
	Price       int64    `json:"price"`
	OldPrice    int64    `json:"oldPrice"`
	Area        float64  `json:"area"`
	Rooms       int      `json:"rooms"`
	Floor       int      `json:"floor"`
	Floors      int      `json:"floors"`
	Year        int      `json:"year"`
	Image       string   `json:"image"`
	Popular     bool     `json:"popular"`
	IsNew       bool     `json:"isNew"`
	IsHit       bool     `json:"isHit"`
	Description string   `json:"description"`
	Features    []string `json:"features"`
	Lat         float64  `json:"lat,omitempty"` // координаты для карты (необязательны)
	Lng         float64  `json:"lng,omitempty"`
}

// User — пользователь личного кабинета.
type User struct {
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	Salt      string    `json:"salt"`
	Hash      string    `json:"hash"`
	Favorites []string  `json:"favorites"`
	Role      string    `json:"role,omitempty"` // "admin" у администратора, у остальных пусто
	CreatedAt time.Time `json:"createdAt"`
}

// Request — заявка с сайта.
type Request struct {
	ID          int64      `json:"id"`
	Email       string     `json:"email"`
	Name        string     `json:"name"`
	Phone       string     `json:"phone"`
	Date        string     `json:"date"`
	Topic       string     `json:"topic"`
	Property    string     `json:"property"`
	Comment     string     `json:"comment"`
	Status      string     `json:"status"` // "new" (пусто у старых заявок = new) или "cancelled"
	CreatedAt   time.Time  `json:"createdAt"`
	CancelledAt *time.Time `json:"cancelledAt,omitempty"`
}

// Review — отзыв клиента (стартовые лежат в data/reviews.json, новые дописываются туда же).
type Review struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Deal      string `json:"deal"`
	Rating    int    `json:"rating"`
	Text      string `json:"text"`
	CreatedAt string `json:"createdAt"` // дата в формате 2006-01-02
}

const (
	StatusNew       = "new"
	StatusCancelled = "cancelled"
	// статусы "in_work" и "done" выставляет администратор (см. admin.go)
)

// Store хранит данные в JSON-файлах (учебная замена базе данных).
type Store struct {
	mu         sync.RWMutex
	dir        string
	properties []Property
	users      map[string]*User
	requests   []Request
	reviews    []Review
}

func NewStore(dir string) (*Store, error) {
	s := &Store{dir: dir, users: map[string]*User{}}
	if err := s.readJSON("properties.json", &s.properties, true); err != nil {
		return nil, err
	}
	var users []*User
	if err := s.readJSON("users.json", &users, false); err != nil {
		return nil, err
	}
	for _, u := range users {
		s.users[u.Email] = u
	}
	if err := s.readJSON("requests.json", &s.requests, false); err != nil {
		return nil, err
	}
	if err := s.readJSON("reviews.json", &s.reviews, false); err != nil {
		return nil, err
	}
	return s, nil
}

func (s *Store) readJSON(name string, v any, required bool) error {
	data, err := os.ReadFile(filepath.Join(s.dir, name))
	if err != nil {
		if errors.Is(err, os.ErrNotExist) && !required {
			return nil
		}
		return err
	}
	return json.Unmarshal(data, v)
}

func (s *Store) writeJSON(name string, v any) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	tmp := filepath.Join(s.dir, name+".tmp")
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, filepath.Join(s.dir, name))
}

// saveUsers вызывается при удержании блокировки на запись.
func (s *Store) saveUsers() error {
	list := make([]*User, 0, len(s.users))
	for _, u := range s.users {
		list = append(list, u)
	}
	return s.writeJSON("users.json", list)
}

func (s *Store) Properties(category, query string) []Property {
	s.mu.RLock()
	defer s.mu.RUnlock()
	query = strings.ToLower(strings.TrimSpace(query))
	out := make([]Property, 0, len(s.properties))
	for _, p := range s.properties {
		if category != "" && p.Category != category {
			continue
		}
		if query != "" && !strings.Contains(strings.ToLower(p.Title+" "+p.District+" "+p.Address), query) {
			continue
		}
		out = append(out, p)
	}
	return out
}

func (s *Store) Property(id string) (Property, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, p := range s.properties {
		if p.ID == id {
			return p, true
		}
	}
	return Property{}, false
}

func (s *Store) AddUser(u *User) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.users[u.Email]; exists {
		return errors.New("пользователь с таким e-mail уже зарегистрирован")
	}
	s.users[u.Email] = u
	return s.saveUsers()
}

func (s *Store) User(email string) (User, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	u, ok := s.users[email]
	if !ok {
		return User{}, false
	}
	cp := *u
	cp.Favorites = append([]string{}, u.Favorites...)
	return cp, true
}

// ToggleFavorite добавляет или убирает объект из избранного, возвращает новый список.
func (s *Store) ToggleFavorite(email, propertyID string) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.users[email]
	if !ok {
		return nil, errors.New("пользователь не найден")
	}
	found := false
	next := make([]string, 0, len(u.Favorites)+1)
	for _, id := range u.Favorites {
		if id == propertyID {
			found = true
			continue
		}
		next = append(next, id)
	}
	if !found {
		next = append(next, propertyID)
	}
	u.Favorites = next
	return append([]string{}, next...), s.saveUsers()
}

func (s *Store) AddRequest(r Request) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	r.ID = time.Now().UnixNano()
	r.CreatedAt = time.Now()
	r.Status = StatusNew
	s.requests = append(s.requests, r)
	return s.writeJSON("requests.json", s.requests)
}

func (s *Store) RequestsByEmail(email string) []Request {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := []Request{}
	for _, r := range s.requests {
		if r.Email == email {
			out = append(out, r)
		}
	}
	return out
}

var (
	ErrRequestNotFound = errors.New("заявка не найдена")
	ErrRequestClosed   = errors.New("заявка уже отменена")
)

// CancelRequest отменяет заявку, но только если она принадлежит пользователю с этим e-mail.
// Запись не удаляется: меняется статус, чтобы менеджер видел историю.
func (s *Store) CancelRequest(email, id string) (Request, error) {
	n, err := strconv.ParseInt(id, 10, 64)
	if err != nil {
		return Request{}, ErrRequestNotFound
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.requests {
		r := &s.requests[i]
		if r.ID != n || r.Email != email {
			continue
		}
		if r.Status == StatusCancelled {
			return *r, ErrRequestClosed
		}
		now := time.Now()
		r.Status, r.CancelledAt = StatusCancelled, &now
		return *r, s.writeJSON("requests.json", s.requests)
	}
	return Request{}, ErrRequestNotFound
}

// Reviews возвращает копию списка отзывов.
func (s *Store) Reviews() []Review {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]Review{}, s.reviews...)
}

// AddReview сохраняет новый отзыв и возвращает его с присвоенными id и датой.
func (s *Store) AddReview(r Review) (Review, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	r.ID = strconv.FormatInt(time.Now().UnixNano(), 10)
	r.CreatedAt = time.Now().Format("2006-01-02")
	s.reviews = append(s.reviews, r)
	return r, s.writeJSON("reviews.json", s.reviews)
}
