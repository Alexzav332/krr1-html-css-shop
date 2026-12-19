package main

import (
	"errors"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

// Роли: у обычного пользователя поле Role пустое, у администратора — "admin".
const RoleAdmin = "admin"

// adminEmail — e-mail, который получает роль администратора (переменная окружения ADMIN_EMAIL).
// Зарегистрируйтесь с этим адресом, и аккаунт станет админским. Другим способом роль получить нельзя.
func adminEmail() string {
	if v := strings.ToLower(strings.TrimSpace(os.Getenv("ADMIN_EMAIL"))); v != "" {
		return v
	}
	return "admin@kvadrat.ru"
}

func roleFor(email string) string {
	if strings.ToLower(strings.TrimSpace(email)) == adminEmail() {
		return RoleAdmin
	}
	return ""
}

func roleOf(u User) string {
	if u.Role == RoleAdmin {
		return RoleAdmin
	}
	return "user"
}

// PromoteAdmin выдаёт роль admin уже существующему пользователю (вызывается при старте сервера).
func (s *Store) PromoteAdmin(email string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if u, ok := s.users[email]; ok && u.Role != RoleAdmin {
		u.Role = RoleAdmin
		_ = s.saveUsers()
	}
}

// admin — обёртка для маршрутов администратора: сначала вход, затем проверка роли.
func (s *Server) admin(next func(http.ResponseWriter, *http.Request, User)) http.HandlerFunc {
	return s.auth(func(w http.ResponseWriter, r *http.Request, u User) {
		if u.Role != RoleAdmin {
			writeError(w, http.StatusForbidden, "доступ только для администратора")
			return
		}
		next(w, r, u)
	})
}

/* ===== хранилище ===== */

var (
	ErrPropertyNotFound = errors.New("объект не найден")
	ErrReviewNotFound   = errors.New("отзыв не найден")
)

// AllRequests возвращает копию всех заявок.
func (s *Store) AllRequests() []Request {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return append([]Request{}, s.requests...)
}

// SetRequestStatus меняет статус заявки (new, in_work, done, cancelled).
func (s *Store) SetRequestStatus(id, status string) (Request, error) {
	n, err := strconv.ParseInt(id, 10, 64)
	if err != nil {
		return Request{}, ErrRequestNotFound
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.requests {
		r := &s.requests[i]
		if r.ID != n {
			continue
		}
		r.Status = status
		if status == StatusCancelled {
			if r.CancelledAt == nil {
				now := time.Now()
				r.CancelledAt = &now
			}
		} else {
			r.CancelledAt = nil
		}
		return *r, s.writeJSON("requests.json", s.requests)
	}
	return Request{}, ErrRequestNotFound
}

// AddProperty добавляет объект; id создаёт сервер, чтобы клиент не мог подменить чужой.
func (s *Store) AddProperty(p Property) (Property, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	p.ID = "obj-" + strconv.FormatInt(time.Now().UnixMilli(), 36)
	s.properties = append(s.properties, p)
	return p, s.writeJSON("properties.json", s.properties)
}

func (s *Store) UpdateProperty(id string, p Property) (Property, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.properties {
		if s.properties[i].ID == id {
			p.ID = id
			s.properties[i] = p
			return p, s.writeJSON("properties.json", s.properties)
		}
	}
	return Property{}, ErrPropertyNotFound
}

func (s *Store) DeleteProperty(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	next := make([]Property, 0, len(s.properties))
	found := false
	for _, p := range s.properties {
		if p.ID == id {
			found = true
			continue
		}
		next = append(next, p)
	}
	if !found {
		return ErrPropertyNotFound
	}
	s.properties = next
	return s.writeJSON("properties.json", s.properties)
}

func (s *Store) DeleteReview(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	next := make([]Review, 0, len(s.reviews))
	found := false
	for _, r := range s.reviews {
		if r.ID == id {
			found = true
			continue
		}
		next = append(next, r)
	}
	if !found {
		return ErrReviewNotFound
	}
	s.reviews = next
	return s.writeJSON("reviews.json", s.reviews)
}

/* ===== обработчики ===== */

var requestStatuses = map[string]bool{"new": true, "in_work": true, "done": true, "cancelled": true}
var propertyCategories = map[string]bool{"flat": true, "new": true, "house": true, "commerce": true}

func (s *Server) adminRequests(w http.ResponseWriter, r *http.Request, u User) {
	list := s.store.AllRequests()
	out := make([]map[string]any, 0, len(list))
	for _, req := range list {
		out = append(out, requestView(req))
	}
	writeJSON(w, http.StatusOK, map[string]any{"requests": out})
}

func (s *Server) adminSetStatus(w http.ResponseWriter, r *http.Request, u User) {
	var in struct {
		Status string `json:"status"`
	}
	if !readBody(w, r, &in) {
		return
	}
	if !requestStatuses[in.Status] {
		writeError(w, http.StatusBadRequest, "неизвестный статус заявки")
		return
	}
	req, err := s.store.SetRequestStatus(r.PathValue("id"), in.Status)
	switch {
	case errors.Is(err, ErrRequestNotFound):
		writeError(w, http.StatusNotFound, err.Error())
	case err != nil:
		writeError(w, http.StatusInternalServerError, "не удалось сохранить статус")
	default:
		writeJSON(w, http.StatusOK, map[string]any{"request": requestView(req)})
	}
}

// validateProperty чистит и проверяет объект. Возвращает текст ошибки или пустую строку.
func validateProperty(p *Property) string {
	p.Title = strings.TrimSpace(p.Title)
	p.District = strings.TrimSpace(p.District)
	p.Address = strings.TrimSpace(p.Address)
	p.Description = strings.TrimSpace(p.Description)
	switch {
	case utf8.RuneCountInString(p.Title) < 3:
		return "название слишком короткое (минимум 3 символа)"
	case !propertyCategories[p.Category]:
		return "неизвестный тип объекта"
	case utf8.RuneCountInString(p.District) < 2:
		return "укажите район"
	case p.Price <= 0:
		return "цена должна быть больше нуля"
	case p.Area <= 0:
		return "площадь должна быть больше нуля"
	case p.Floors < 1 || p.Floor < 0 || p.Rooms < 0:
		return "проверьте этаж, этажность и число комнат"
	case strings.ContainsAny(p.Image, "/\\."):
		return "некорректное имя фото"
	}
	if p.OldPrice < 0 {
		p.OldPrice = 0
	}
	// координаты нужны только парой и в допустимых границах, иначе карта поставит объект в центр района
	if (p.Lat == 0) != (p.Lng == 0) || p.Lat < -90 || p.Lat > 90 || p.Lng < -180 || p.Lng > 180 {
		p.Lat, p.Lng = 0, 0
	}
	if p.Image == "" {
		p.Image = "obj-1"
	}
	if utf8.RuneCountInString(p.Description) > 600 {
		p.Description = string([]rune(p.Description)[:600])
	}
	if p.Features == nil {
		p.Features = []string{}
	}
	return ""
}

func (s *Server) adminCreateProperty(w http.ResponseWriter, r *http.Request, u User) {
	var in Property
	if !readBody(w, r, &in) {
		return
	}
	if msg := validateProperty(&in); msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	p, err := s.store.AddProperty(in)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "не удалось сохранить объект")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"property": enrich(p)})
}

func (s *Server) adminUpdateProperty(w http.ResponseWriter, r *http.Request, u User) {
	var in Property
	if !readBody(w, r, &in) {
		return
	}
	if msg := validateProperty(&in); msg != "" {
		writeError(w, http.StatusBadRequest, msg)
		return
	}
	p, err := s.store.UpdateProperty(r.PathValue("id"), in)
	switch {
	case errors.Is(err, ErrPropertyNotFound):
		writeError(w, http.StatusNotFound, err.Error())
	case err != nil:
		writeError(w, http.StatusInternalServerError, "не удалось сохранить объект")
	default:
		writeJSON(w, http.StatusOK, map[string]any{"property": enrich(p)})
	}
}

func (s *Server) adminDeleteProperty(w http.ResponseWriter, r *http.Request, u User) {
	err := s.store.DeleteProperty(r.PathValue("id"))
	switch {
	case errors.Is(err, ErrPropertyNotFound):
		writeError(w, http.StatusNotFound, err.Error())
	case err != nil:
		writeError(w, http.StatusInternalServerError, "не удалось удалить объект")
	default:
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	}
}

func (s *Server) adminDeleteReview(w http.ResponseWriter, r *http.Request, u User) {
	err := s.store.DeleteReview(r.PathValue("id"))
	switch {
	case errors.Is(err, ErrReviewNotFound):
		writeError(w, http.StatusNotFound, err.Error())
	case err != nil:
		writeError(w, http.StatusInternalServerError, "не удалось удалить отзыв")
	default:
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	}
}
