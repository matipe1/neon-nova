package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"

	authdb "github.com/matipe1/neon-nova/apps/api/internal/auth/db"
)

func TestAdminOrdersPostgres(t *testing.T) {
	dsn := os.Getenv("ORDERS_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("requiere una base PostgreSQL de prueba migrada")
	}
	pool, err := pgxpool.New(t.Context(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := pool.Exec(t.Context(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}

	const subject = "orders-test-admin"
	const requestID = "11111111-2222-4333-8444-555555555555"
	const confirmedID = "11111111-2222-4333-8444-555555555556"
	exec("DELETE FROM nn_orders WHERE id IN ($1, $2)", requestID, confirmedID)
	exec(`INSERT INTO nn_orders (id, checkout_signature, submitted_name, submitted_phone, status, total_price)
		VALUES ($1, 'test', 'Cliente prueba', '3510000000', 'UNCONFIRMED', 100.50),
		       ($2, 'test', 'Cliente prueba', '3510000001', 'CONFIRMED', 200)`, requestID, confirmedID)
	exec(`INSERT INTO nn_order_items (order_id, position, product_id, item_name, quantity, unit_sale_price)
		VALUES ($1, 1, 'producto-de-prueba', 'Pieza de prueba', 1, 100.50)`, requestID)
	token := rand.Text()
	hash := sha256.Sum256([]byte(token))
	exec("INSERT INTO nn_panel_sessions (token_hash, google_subject, expires_at) VALUES ($1, $2, now() + interval '1 hour')", hash[:], subject)
	defer exec("DELETE FROM nn_panel_sessions WHERE token_hash = $1", hash[:])
	defer exec("DELETE FROM nn_orders WHERE id IN ($1, $2)", requestID, confirmedID)

	router := echo.New()
	registerOrders(router, pool, authdb.New(pool), subject)
	get := func(path, session string, status int) []byte {
		t.Helper()
		request := httptest.NewRequest(http.MethodGet, path, nil)
		if session != "" {
			request.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: session})
		}
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, request)
		if recorder.Code != status {
			t.Fatalf("%s: HTTP %d, esperaba %d: %s", path, recorder.Code, status, recorder.Body)
		}
		return recorder.Body.Bytes()
	}

	get("/api/admin/orders", "", http.StatusUnauthorized)
	get("/api/admin/orders?status=PENDING", token, http.StatusBadRequest)
	body := get("/api/admin/orders?status=UNCONFIRMED", token, http.StatusOK)
	var result struct {
		Orders []struct{ ID string }
	}
	if err := json.Unmarshal(body, &result); err != nil {
		t.Fatal(err)
	}
	if len(result.Orders) != 1 || result.Orders[0].ID != requestID {
		t.Fatalf("listado filtrado inesperado: %s", body)
	}
	body = get("/api/admin/orders/"+requestID, token, http.StatusOK)
	var detail struct {
		Items []struct {
			UnitSalePrice string `json:"unit_sale_price"`
		}
	}
	if err := json.Unmarshal(body, &detail); err != nil {
		t.Fatal(err)
	}
	if len(detail.Items) != 1 || detail.Items[0].UnitSalePrice != "100.50" {
		t.Fatalf("precio histórico inesperado: %s", body)
	}
	get("/api/admin/orders/11111111-2222-4333-8444-555555555557", token, http.StatusNotFound)
}
