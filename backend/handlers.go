package main

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"
)

type Server struct {
	store    *Store
	sessions *Sessions
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func readBody(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<16)
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		writeError(w, http.StatusBadRequest, "некорректный JSON")
		return false
	}
	return true
}

func publicUser(u User) map[string]any {
	return map[string]any{"name": u.Name, "email": u.Email, "favorites": u.Favorites, "role": roleOf(u)}
}

// currentUser возвращает пользователя по токену (если он есть).
func (s *Server) currentUser(r *http.Request) (User, bool) {
	token := bearerToken(r)
	if token == "" {
		return User{}, false
	}
	email, ok := s.sessions.Email(token)
	if !ok {
		return User{}, false
	}
	return s.store.User(email)
}

// auth — обёртка для маршрутов, доступных только после входа.
func (s *Server) auth(next func(http.ResponseWriter, *http.Request, User)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u, ok := s.currentUser(r)
		if !ok {
			writeError(w, http.StatusUnauthorized, "требуется вход в личный кабинет")
			return
		}
		next(w, r, u)
	}
}

func (s *Server) routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})
	mux.HandleFunc("GET /api/properties", s.listProperties)
	mux.HandleFunc("GET /api/properties/{id}", s.getProperty)
	mux.HandleFunc("GET /api/mortgage", s.mortgage)
	mux.HandleFunc("POST /api/requests", s.createRequest)
	mux.HandleFunc("POST /api/register", s.register)
	mux.HandleFunc("POST /api/login", s.login)
	mux.HandleFunc("POST /api/logout", s.logout)
	mux.HandleFunc("GET /api/me", s.auth(s.me))
	mux.HandleFunc("POST /api/favorites/{id}", s.auth(s.toggleFavorite))
	mux.HandleFunc("GET /api/my-requests", s.auth(s.myRequests))
	mux.HandleFunc("POST /api/requests/{id}/cancel", s.auth(s.cancelRequest))
	mux.HandleFunc("GET /api/reviews", s.listReviews)
	mux.HandleFunc("POST /api/reviews", s.createReview)

	// админ-панель: каждый маршрут проверяет вход и роль admin
	mux.HandleFunc("GET /api/admin/requests", s.admin(s.adminRequests))
	mux.HandleFunc("PATCH /api/admin/requests/{id}", s.admin(s.adminSetStatus))
	mux.HandleFunc("POST /api/admin/properties", s.admin(s.adminCreateProperty))
	mux.HandleFunc("PUT /api/admin/properties/{id}", s.admin(s.adminUpdateProperty))
	mux.HandleFunc("DELETE /api/admin/properties/{id}", s.admin(s.adminDeleteProperty))
	mux.HandleFunc("DELETE /api/admin/reviews/{id}", s.admin(s.adminDeleteReview))
}

func (s *Server) listProperties(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	writeJSON(w, http.StatusOK, map[string]any{"properties": enrichAll(s.store.Properties(q.Get("cat"), q.Get("q")))})
}

func (s *Server) getProperty(w http.ResponseWriter, r *http.Request) {
	p, ok := s.store.Property(r.PathValue("id"))
	if !ok {
		writeError(w, http.StatusNotFound, "объект не найден")
		return
	}
	writeJSON(w, http.StatusOK, enrich(p))
}

type credentials struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if !readBody(w, r, &c) {
		return
	}
	c.Name, c.Email = strings.TrimSpace(c.Name), strings.ToLower(strings.TrimSpace(c.Email))
	switch {
	case utf8.RuneCountInString(c.Name) < 2:
		writeError(w, http.StatusBadRequest, "введите имя (минимум 2 символа)")
		return
	case !emailRe.MatchString(c.Email):
		writeError(w, http.StatusBadRequest, "введите корректный e-mail")
		return
	case utf8.RuneCountInString(c.Password) < 6:
		writeError(w, http.StatusBadRequest, "пароль должен быть не короче 6 символов")
		return
	}
	salt := randomHex(16)
	u := &User{Name: c.Name, Email: c.Email, Salt: salt, Hash: hashPassword(c.Password, salt), Favorites: []string{}, Role: roleFor(c.Email)}
	if err := s.store.AddUser(u); err != nil {
		writeError(w, http.StatusConflict, err.Error())
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"token": s.sessions.Create(u.Email), "user": publicUser(*u)})
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var c credentials
	if !readBody(w, r, &c) {
		return
	}
	email := strings.ToLower(strings.TrimSpace(c.Email))
	u, ok := s.store.User(email)
	if !ok || !checkPassword(u, c.Password) {
		writeError(w, http.StatusUnauthorized, "неверный e-mail или пароль")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"token": s.sessions.Create(u.Email), "user": publicUser(u)})
}

func (s *Server) logout(w http.ResponseWriter, r *http.Request) {
	s.sessions.Delete(bearerToken(r))
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) me(w http.ResponseWriter, r *http.Request, u User) {
	writeJSON(w, http.StatusOK, map[string]any{"user": publicUser(u)})
}

func (s *Server) toggleFavorite(w http.ResponseWriter, r *http.Request, u User) {
	id := r.PathValue("id")
	if _, ok := s.store.Property(id); !ok {
		writeError(w, http.StatusNotFound, "объект не найден")
		return
	}
	favs, err := s.store.ToggleFavorite(u.Email, id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "не удалось сохранить избранное")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"favorites": favs})
}

// requestView отдаёт id строкой: UnixNano не помещается в число JavaScript без потери точности.
func requestView(r Request) map[string]any {
	status := r.Status
	if status == "" {
		status = StatusNew
	}
	return map[string]any{
		"id": strconv.FormatInt(r.ID, 10), "name": r.Name, "email": r.Email, "phone": r.Phone, "date": r.Date,
		"topic": r.Topic, "property": r.Property, "comment": r.Comment, "status": status,
		"createdAt": r.CreatedAt, "cancelledAt": r.CancelledAt,
	}
}

func (s *Server) myRequests(w http.ResponseWriter, r *http.Request, u User) {
	list := s.store.RequestsByEmail(u.Email)
	out := make([]map[string]any, 0, len(list))
	for _, req := range list {
		out = append(out, requestView(req))
	}
	writeJSON(w, http.StatusOK, map[string]any{"requests": out})
}

func (s *Server) cancelRequest(w http.ResponseWriter, r *http.Request, u User) {
	req, err := s.store.CancelRequest(u.Email, r.PathValue("id"))
	switch {
	case errors.Is(err, ErrRequestNotFound):
		writeError(w, http.StatusNotFound, err.Error())
	case errors.Is(err, ErrRequestClosed):
		writeError(w, http.StatusConflict, err.Error())
	case err != nil:
		writeError(w, http.StatusInternalServerError, "не удалось отменить заявку")
	default:
		writeJSON(w, http.StatusOK, map[string]any{"request": requestView(req)})
	}
}

func (s *Server) createRequest(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Phone    string `json:"phone"`
		Date     string `json:"date"`
		Topic    string `json:"topic"`
		Property string `json:"property"`
		Comment  string `json:"comment"`
		Consent  bool   `json:"consent"`
	}
	if !readBody(w, r, &in) {
		return
	}
	in.Name, in.Email = strings.TrimSpace(in.Name), strings.ToLower(strings.TrimSpace(in.Email))
	switch {
	case utf8.RuneCountInString(in.Name) < 2:
		writeError(w, http.StatusBadRequest, "введите имя")
		return
	case !emailRe.MatchString(in.Email):
		writeError(w, http.StatusBadRequest, "введите корректный e-mail")
		return
	case len(strings.TrimSpace(in.Phone)) < 10:
		writeError(w, http.StatusBadRequest, "введите телефон")
		return
	case strings.TrimSpace(in.Topic) == "":
		writeError(w, http.StatusBadRequest, "выберите тему заявки")
		return
	case !in.Consent:
		writeError(w, http.StatusBadRequest, "нужно согласие на обработку данных")
		return
	}
	if utf8.RuneCountInString(in.Comment) > 500 {
		in.Comment = string([]rune(in.Comment)[:500])
	}
	req := Request{Email: in.Email, Name: in.Name, Phone: in.Phone, Date: in.Date, Topic: in.Topic, Property: in.Property, Comment: in.Comment}
	// если пользователь вошёл, заявка привязывается к его аккаунту
	if u, ok := s.currentUser(r); ok {
		req.Email = u.Email
	}
	if err := s.store.AddRequest(req); err != nil {
		writeError(w, http.StatusInternalServerError, "не удалось сохранить заявку")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]bool{"ok": true})
}

var reviewDeals = map[string]bool{"Покупка": true, "Продажа": true, "Ипотека": true, "Аренда": true}

func (s *Server) listReviews(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"reviews": s.store.Reviews()})
}

func (s *Server) createReview(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name   string `json:"name"`
		Deal   string `json:"deal"`
		Rating int    `json:"rating"`
		Text   string `json:"text"`
	}
	if !readBody(w, r, &in) {
		return
	}
	in.Name, in.Text = strings.TrimSpace(in.Name), strings.TrimSpace(in.Text)
	switch {
	case utf8.RuneCountInString(in.Name) < 2:
		writeError(w, http.StatusBadRequest, "введите имя (минимум 2 символа)")
		return
	case in.Rating < 1 || in.Rating > 5:
		writeError(w, http.StatusBadRequest, "оценка должна быть от 1 до 5")
		return
	case !reviewDeals[in.Deal]:
		writeError(w, http.StatusBadRequest, "выберите, с чем мы вам помогли")
		return
	case utf8.RuneCountInString(in.Text) < 20:
		writeError(w, http.StatusBadRequest, "отзыв слишком короткий (минимум 20 символов)")
		return
	}
	if utf8.RuneCountInString(in.Name) > 60 {
		in.Name = string([]rune(in.Name)[:60])
	}
	if utf8.RuneCountInString(in.Text) > 600 {
		in.Text = string([]rune(in.Text)[:600])
	}
	rev, err := s.store.AddReview(Review{Name: in.Name, Deal: in.Deal, Rating: in.Rating, Text: in.Text})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "не удалось сохранить отзыв")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"review": rev})
}
