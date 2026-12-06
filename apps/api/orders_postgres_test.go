package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/auth"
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
	auth.RegisterSessionRoutes(router, authdb.New(pool), subject, "https://panel.example")
	registerOrders(router, pool, authdb.New(pool), subject, "https://panel.example")
	registerAdminCatalog(router, pool, authdb.New(pool), subject, "https://panel.example")
	registerCustomers(router, pool, authdb.New(pool), subject, "https://panel.example")
	registerInventory(router, pool, authdb.New(pool), subject, "https://panel.example")
	registerFinance(router, pool, authdb.New(pool), subject, "https://panel.example")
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
	page := func(path string) (string, string) {
		t.Helper()
		var result struct {
			Orders     []struct{ ID string }
			NextCursor string `json:"next_cursor"`
		}
		body := get(path, token, http.StatusOK)
		if err := json.Unmarshal(body, &result); err != nil || len(result.Orders) != 1 {
			t.Fatalf("página inesperada: %s", body)
		}
		return result.Orders[0].ID, result.NextCursor
	}
	first, next := page("/api/admin/orders?limit=1")
	second, last := page("/api/admin/orders?limit=1&cursor=" + next)
	if first == second || next == "" || last != "" {
		t.Fatal("el cursor debe recorrer pedidos distintos y terminar al agotar los resultados")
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
	const manualID = "11111111-2222-4333-8444-555555555558"
	defer exec("DELETE FROM nn_orders WHERE id = $1", manualID)
	post := func(origin, payload string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPost, "/api/admin/orders", strings.NewReader(payload))
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("crear pedido: HTTP %d, esperaba %d: %s", rec.Code, want, rec.Body)
		}
	}
	payload := `{"request_id":"` + manualID + `","customer_name":"Cliente manual","customer_phone":"3511234567","status":"BUDGETED","items":[{"item_name":"Pieza única","quantity":2,"unit_sale_price":"120.50"}]}`
	post("https://other.example", payload, http.StatusForbidden)
	post("https://panel.example", payload, http.StatusCreated)
	post("https://panel.example", payload, http.StatusOK)
	post("https://panel.example", strings.Replace(payload, "120.50", "121.50", 1), http.StatusConflict)
	body = get("/api/admin/orders/"+manualID, token, http.StatusOK)
	if !strings.Contains(string(body), `"total_price":"241.00"`) {
		t.Fatalf("total manual inesperado: %s", body)
	}
	budget := `{"version":1,"items":[{"item_name":"Pieza cotizada","quantity":1,"unit_sale_price":"125.00"}]}`
	for _, want := range []int{http.StatusOK, http.StatusConflict} {
		req := httptest.NewRequest(http.MethodPut, "/api/admin/orders/"+requestID+"/budget", strings.NewReader(budget))
		req.Header.Set("Origin", "https://panel.example")
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("presupuesto: HTTP %d, esperaba %d: %s", rec.Code, want, rec.Body)
		}
	}
	body = get("/api/admin/orders/"+requestID, token, http.StatusOK)
	if !strings.Contains(string(body), `"original_web_total":"100.50"`) ||
		!strings.Contains(string(body), `"quoted_total":"125.00"`) {
		t.Fatalf("precios original y cotizado inesperados: %s", body)
	}
	changeStatus := func(orderID, version, status string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPatch, "/api/admin/orders/"+orderID+"/status",
			strings.NewReader(`{"version":`+version+`,"status":"`+status+`"}`))
		req.Header.Set("Origin", "https://panel.example")
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("estado del pedido: HTTP %d, esperaba %d: %s", rec.Code, want, rec.Body)
		}
	}
	changeStatus(requestID, "1", "CONFIRMED", http.StatusConflict)
	changeStatus(requestID, "2", "CONFIRMED", http.StatusOK)
	body = get("/api/admin/orders/"+requestID, token, http.StatusOK)
	if !strings.Contains(string(body), `"agreed_total":"125.00"`) {
		t.Fatalf("importe acordado inesperado: %s", body)
	}

	exec(`INSERT INTO nn_products (id, slug, data) VALUES ('orders-test-stock', 'orders-test-stock', '{"fulfillment":"STOCK_ONLY"}')`)
	defer exec("DELETE FROM nn_products WHERE id = 'orders-test-stock'")
	exec("INSERT INTO nn_finished_stock (product_id, available) VALUES ('orders-test-stock', 1)")
	defer exec("DELETE FROM nn_finished_stock WHERE product_id = 'orders-test-stock'")
	defer exec("DELETE FROM nn_order_reservations WHERE order_id = $1", manualID)
	exec("UPDATE nn_order_items SET product_id = 'orders-test-stock' WHERE order_id = $1", manualID)
	changeStatus(manualID, "1", "CONFIRMED", http.StatusConflict)
	exec("UPDATE nn_finished_stock SET available = 2 WHERE product_id = 'orders-test-stock'")
	changeStatus(manualID, "1", "CONFIRMED", http.StatusOK)
	changeStatus(manualID, "2", "CANCELLED", http.StatusOK)
	var available int
	if err := pool.QueryRow(t.Context(), "SELECT available FROM nn_finished_stock WHERE product_id = 'orders-test-stock'").Scan(&available); err != nil || available != 2 {
		t.Fatalf("stock tras cancelar: %d, error: %v", available, err)
	}
	defer exec("DELETE FROM nn_order_payments WHERE order_id = $1", requestID)
	const paymentID = "11111111-2222-4333-8444-555555555559"
	const refundID = "11111111-2222-4333-8444-555555555560"
	movement := func(path, payload string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPost, "/api/admin/orders/"+path, strings.NewReader(payload))
		req.Header.Set("Origin", "https://panel.example")
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("movimiento: HTTP %d, esperaba %d: %s", rec.Code, want, rec.Body)
		}
	}
	payment := `{"request_id":"` + paymentID + `","amount":"50.00","method":"TRANSFER","occurred_at":"2026-01-01T12:00:00Z"}`
	movement(manualID+"/payments", payment, http.StatusConflict)
	movement(requestID+"/payments", payment, http.StatusCreated)
	movement(requestID+"/payments", payment, http.StatusOK)
	movement(requestID+"/payments", strings.Replace(payment, "50.00", "55.00", 1), http.StatusConflict)
	refund := `{"request_id":"` + refundID + `","amount":"20.00","occurred_at":"2026-01-01T12:00:00Z"}`
	movement(requestID+"/payments/"+paymentID+"/refunds", refund, http.StatusCreated)
	body = get("/api/admin/orders/"+requestID, token, http.StatusOK)
	if !strings.Contains(string(body), `"balance":"95.00"`) {
		t.Fatalf("saldo inesperado: %s", body)
	}
	get("/api/admin/catalog", "", http.StatusUnauthorized)
	get("/api/admin/catalog", token, http.StatusOK)
	const categoryID = "11111111-2222-4333-8444-555555555580"
	const productID = "orders-admin-product"
	defer exec("DELETE FROM nn_categories WHERE id = $1", categoryID)
	defer exec("DELETE FROM nn_products WHERE id = $1", productID)
	defer exec("DELETE FROM nn_finished_stock WHERE product_id = $1", productID)
	putCatalog := func(path, payload string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPut, "/api/admin/catalog/"+path, strings.NewReader(payload))
		req.Header.Set("Origin", "https://panel.example")
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("catálogo: HTTP %d, esperaba %d: %s", rec.Code, want, rec.Body)
		}
	}
	putCatalog("categories/"+categoryID, `{"id":"`+categoryID+`","name":"Prueba","published":true}`, http.StatusNoContent)
	product := `{"id":"` + productID + `","category_id":"` + categoryID + `","create":true,"published":true,
		"data":{"name":"Árbol de prueba","sale_price":150,"fulfillment":"STOCK_ONLY","variants":[]},
		"stock":[{"variant_id":"","available":3,"expected":0}]}`
	putCatalog("products/"+productID, product, http.StatusNoContent)
	body = get("/api/admin/catalog", token, http.StatusOK)
	type catalogProduct struct {
		ID            string
		Slug          string
		StockQuantity int `json:"stock_quantity"`
	}
	var catalog struct {
		Products []catalogProduct
	}
	if err := json.Unmarshal(body, &catalog); err != nil || !slices.ContainsFunc(catalog.Products, func(product catalogProduct) bool {
		return product.ID == productID && product.Slug == "arbol-de-prueba" && product.StockQuantity == 3
	}) {
		t.Fatalf("catálogo administrativo inesperado: %s", body)
	}

	get("/api/admin/customers", "", http.StatusUnauthorized)
	get("/api/admin/customers", token, http.StatusOK)
	defer exec("DELETE FROM nn_customers WHERE phone = '+54 9 3511234599'")
	createCustomer := func(phone string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPost, "/api/admin/customers", strings.NewReader(
			`{"first_name":"Cliente Prueba","phone":"`+phone+`","type":"PARTICULAR"}`))
		req.Header.Set("Origin", "https://panel.example")
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("cliente: HTTP %d, esperaba %d: %s", rec.Code, want, rec.Body)
		}
	}
	createCustomer("+54 9 3511234599", http.StatusCreated)
	createCustomer("3511234599", http.StatusConflict)
	const materialID = "11111111-2222-4333-8444-555555555590"
	defer exec("DELETE FROM nn_materials WHERE id = $1", materialID)
	writeMaterial := func(method, suffix, body string, want int) {
		t.Helper()
		req := httptest.NewRequest(method, "/api/admin/inventory/supplies/"+materialID+suffix, strings.NewReader(body))
		req.Header.Set("Origin", "https://panel.example")
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("inventario: HTTP %d, esperaba %d: %s", rec.Code, want, rec.Body)
		}
	}
	get("/api/admin/inventory/supplies", "", http.StatusUnauthorized)
	writeMaterial(http.MethodPut, "", `{"name":"Imanes","unit":"unit","cost":10,"stock":5,"low_stock":1}`, http.StatusNoContent)
	body = get("/api/admin/inventory/supplies", token, http.StatusOK)
	var materials []struct {
		ID        string
		UpdatedAt string `json:"updated_at"`
	}
	if err := json.Unmarshal(body, &materials); err != nil || len(materials) != 1 {
		t.Fatalf("inventario: %s", body)
	}
	adjust := `{"expected_at":"` + materials[0].UpdatedAt + `","delta":-3}`
	writeMaterial(http.MethodPatch, "/stock", adjust, http.StatusNoContent)
	writeMaterial(http.MethodPatch, "/stock", adjust, http.StatusConflict)
	get("/api/admin/finance/transactions", "", http.StatusUnauthorized)
	body = get("/api/admin/finance/transactions", token, http.StatusOK)
	var finances []struct {
		Type    string
		OrderID string `json:"order_id"`
	}
	if err := json.Unmarshal(body, &finances); err != nil || len(finances) != 2 ||
		finances[0].OrderID != requestID || finances[1].OrderID != requestID ||
		finances[0].Type == finances[1].Type {
		t.Fatalf("cobros y devolución en finanzas: %s", body)
	}
	defer func() {
		if _, err := pool.Exec(t.Context(), "DELETE FROM nn_order_material_usage WHERE order_id = $1", requestID); err != nil {
			t.Log(err)
		}
	}()
	complete := func(quantity string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPatch, "/api/admin/orders/"+requestID+"/status", strings.NewReader(
			`{"status":"COMPLETED","version":3,"materials":[{"material_id":"`+materialID+`","quantity":"`+quantity+`"}]}`))
		req.Header.Set("Origin", "https://panel.example")
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("finalización: HTTP %d, esperaba %d: %s", rec.Code, want, rec.Body)
		}
	}
	complete("3", http.StatusConflict)
	complete("1", http.StatusOK)
	complete("1", http.StatusConflict)
	var stock string
	if err := pool.QueryRow(t.Context(), "SELECT stock::text FROM nn_materials WHERE id = $1", materialID).Scan(&stock); err != nil || stock != "1" {
		t.Fatalf("stock tras finalizar: %s, error: %v", stock, err)
	}
	logout := func(origin string, want int) {
		t.Helper()
		req := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
		req.Header.Set("Origin", origin)
		req.AddCookie(&http.Cookie{Name: "__Host-nn-panel-session", Value: token})
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != want {
			t.Fatalf("cierre de sesión: HTTP %d, esperaba %d", rec.Code, want)
		}
	}
	logout("https://other.example", http.StatusForbidden)
	get("/api/auth/session", token, http.StatusOK)
	logout("https://panel.example", http.StatusNoContent)
	get("/api/auth/session", token, http.StatusUnauthorized)
	get("/api/admin/orders", token, http.StatusUnauthorized)
	logout("https://panel.example", http.StatusNoContent)
}
