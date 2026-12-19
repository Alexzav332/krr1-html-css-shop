package main

import (
	"math"
	"net/http"
	"net/url"
	"strconv"
)

// PropertyView — объект недвижимости и поля, которые считает сервер:
// размер скидки, выгода в рублях и цена за квадратный метр.
type PropertyView struct {
	Property
	Discount    int   `json:"discount"`    // скидка, %
	Savings     int64 `json:"savings"`     // выгода в рублях (старая цена − новая)
	PricePerSqm int64 `json:"pricePerSqm"` // цена за м²
}

func discountPercent(price, oldPrice int64) int {
	if oldPrice <= 0 || oldPrice <= price {
		return 0
	}
	return int(math.Round((1 - float64(price)/float64(oldPrice)) * 100))
}

func enrich(p Property) PropertyView {
	v := PropertyView{Property: p, Discount: discountPercent(p.Price, p.OldPrice)}
	if v.Discount > 0 {
		v.Savings = p.OldPrice - p.Price
	}
	if p.Area > 0 {
		v.PricePerSqm = int64(math.Round(float64(p.Price) / p.Area))
	}
	return v
}

func enrichAll(list []Property) []PropertyView {
	out := make([]PropertyView, 0, len(list))
	for _, p := range list {
		out = append(out, enrich(p))
	}
	return out
}

// Mortgage — результат расчёта ипотеки по аннуитетной схеме.
type Mortgage struct {
	Price       int64   `json:"price"`
	DownPercent float64 `json:"downPercent"`
	Down        int64   `json:"down"`
	Loan        int64   `json:"loan"`
	Rate        float64 `json:"rate"`
	Years       int     `json:"years"`
	Monthly     int64   `json:"monthly"`     // платёж в месяц
	Total       int64   `json:"total"`       // всего выплатите банку
	Overpayment int64   `json:"overpayment"` // переплата по процентам
}

// calcMortgage: платёж = долг × r / (1 − (1+r)^−n), где r — ставка в месяц, n — число месяцев.
func calcMortgage(price int64, downPercent, rate float64, years int) Mortgage {
	down := math.Round(float64(price) * downPercent / 100)
	loan := float64(price) - down
	n := float64(years * 12)
	r := rate / 100 / 12
	var monthly float64
	if r == 0 {
		monthly = loan / n
	} else {
		monthly = loan * r / (1 - math.Pow(1+r, -n))
	}
	total := monthly * n
	return Mortgage{
		Price: price, DownPercent: downPercent, Down: int64(down), Loan: int64(loan),
		Rate: rate, Years: years,
		Monthly: int64(math.Round(monthly)), Total: int64(math.Round(total)),
		Overpayment: int64(math.Round(total - loan)),
	}
}

func queryFloat(q url.Values, key string, def float64) (float64, error) {
	raw := q.Get(key)
	if raw == "" {
		return def, nil
	}
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return 0, err
	}
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0, strconv.ErrSyntax
	}
	return v, nil
}

// GET /api/mortgage?id=kv-arbat&down=20&rate=12&years=20
// Вместо id можно передать price (в рублях).
func (s *Server) mortgage(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	var price int64
	if id := q.Get("id"); id != "" {
		p, ok := s.store.Property(id)
		if !ok {
			writeError(w, http.StatusNotFound, "объект не найден")
			return
		}
		price = p.Price
	} else {
		v, err := queryFloat(q, "price", 0)
		if err != nil || v <= 0 {
			writeError(w, http.StatusBadRequest, "укажите id объекта или цену (price)")
			return
		}
		price = int64(v)
	}
	down, e1 := queryFloat(q, "down", 20)
	rate, e2 := queryFloat(q, "rate", 12)
	years, e3 := queryFloat(q, "years", 20)
	if e1 != nil || e2 != nil || e3 != nil {
		writeError(w, http.StatusBadRequest, "параметры down, rate и years должны быть числами")
		return
	}
	switch {
	case down < 10 || down > 90:
		writeError(w, http.StatusBadRequest, "первоначальный взнос — от 10% до 90%")
		return
	case rate < 0 || rate > 30:
		writeError(w, http.StatusBadRequest, "ставка — от 0% до 30% годовых")
		return
	case years < 1 || years > 30 || years != math.Trunc(years):
		writeError(w, http.StatusBadRequest, "срок — целое число лет от 1 до 30")
		return
	}
	writeJSON(w, http.StatusOK, calcMortgage(price, down, rate, int(years)))
}
