package checkout

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/checkout/db"
)

var (
	phonePattern    = regexp.MustCompile(`^\+?[0-9 ().-]+$`)
	phoneSeparators = strings.NewReplacer("+", "", " ", "", "(", "", ")", "", ".", "", "-", "")
	pricePattern    = regexp.MustCompile(`^[0-9]{1,10}(\.[0-9]{1,2})?$`)
)

type request struct {
	ID       string `json:"request_id"`
	Customer string `json:"customer"`
	Phone    string `json:"phone"`
	Notes    string `json:"notes"`
	Delivery string `json:"delivery"`
	Payment  string `json:"payment"`
	Lines    []line `json:"lines"`
}

type line struct {
	ProductID string      `json:"productId"`
	VariantID string      `json:"variantId"`
	Quantity  int         `json:"quantity"`
	Notes     string      `json:"notes"`
	Price     json.Number `json:"price"`
}

type receipt struct {
	Reference string      `json:"reference"`
	Total     json.Number `json:"total"`
}

type result struct {
	receipt
	Created bool   `json:"created"`
	Code    string `json:"code"`
}

type checkoutError struct {
	status int
	Code   string `json:"code"`
	Field  string `json:"field,omitempty"`
}

func (e checkoutError) Error() string   { return e.Code }
func (e checkoutError) StatusCode() int { return e.status }
func (e checkoutError) MarshalJSON() ([]byte, error) {
	type body checkoutError
	return json.Marshal(body(e))
}

func Create(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		decoder := json.NewDecoder(http.MaxBytesReader(c.Response(), c.Request().Body, 64<<10))
		var input request
		if err := decoder.Decode(&input); err != nil || decoder.Decode(new(json.RawMessage)) != io.EOF {
			return checkoutError{status: http.StatusBadRequest, Code: "INVALID_CHECKOUT", Field: "body"}
		}
		if field := input.validate(); field != "" {
			return checkoutError{status: http.StatusBadRequest, Code: "INVALID_CHECKOUT", Field: field}
		}

		payload, err := json.Marshal(input)
		if err != nil {
			return internalError(c, err)
		}
		raw, err := queries.CreateCheckout(c.Request().Context(), payload)
		if err != nil {
			return internalError(c, err)
		}
		var saved result
		if err := json.Unmarshal(raw, &saved); err != nil {
			return internalError(c, err)
		}
		if saved.Code != "" {
			return checkoutError{status: http.StatusConflict, Code: saved.Code}
		}
		status := http.StatusOK
		if saved.Created {
			status = http.StatusCreated
		}
		return c.JSON(status, saved.receipt)
	}
}

func internalError(c *echo.Context, err error) error {
	// PostgreSQL error details can include input values.
	requestID := c.Response().Header().Get(echo.HeaderXRequestID)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		log.Printf("checkout request_id=%q sqlstate=%s", requestID, pgErr.Code)
	} else {
		log.Printf("checkout request_id=%q error_type=%T", requestID, err)
	}
	return echo.ErrInternalServerError
}

func (r *request) validate() string {
	var id pgtype.UUID
	if err := id.Scan(r.ID); err != nil || !id.Valid {
		return "request_id"
	}
	r.ID = id.String()
	r.Customer = strings.TrimSpace(r.Customer)
	r.Phone = strings.TrimSpace(r.Phone)
	r.Notes = strings.TrimSpace(r.Notes)

	digits := len(phoneSeparators.Replace(r.Phone))
	switch {
	case strings.ContainsRune(r.Customer, 0) || utf8.RuneCountInString(r.Customer) < 2 || utf8.RuneCountInString(r.Customer) > 100:
		return "customer"
	case !phonePattern.MatchString(r.Phone) || digits < 10 || digits > 15:
		return "phone"
	case strings.ContainsRune(r.Notes, 0) || utf8.RuneCountInString(r.Notes) > 400:
		return "notes"
	case r.Delivery != "" && r.Delivery != "Retiro" && r.Delivery != "Envío":
		return "delivery"
	case r.Payment != "" && r.Payment != "Transferencia" && r.Payment != "Efectivo":
		return "payment"
	case len(r.Lines) < 1 || len(r.Lines) > 30:
		return "lines"
	}

	for i := range r.Lines {
		item := &r.Lines[i]
		if field := item.validate(); field != "" {
			return "lines[" + strconv.Itoa(i) + "]." + field
		}
	}
	return ""
}

func (l *line) validate() string {
	l.Notes = strings.TrimSpace(l.Notes)
	price := l.Price.String()
	switch {
	case strings.TrimSpace(l.ProductID) == "" || strings.ContainsRune(l.ProductID, 0):
		return "productId"
	case strings.ContainsRune(l.VariantID, 0):
		return "variantId"
	case l.Quantity < 1 || l.Quantity > 99:
		return "quantity"
	case strings.ContainsRune(l.Notes, 0) || utf8.RuneCountInString(l.Notes) > 150:
		return "notes"
	case !pricePattern.MatchString(price):
		return "price"
	}
	if strings.Contains(price, ".") {
		l.Price = json.Number(strings.TrimRight(strings.TrimRight(price, "0"), "."))
	}
	return ""
}
