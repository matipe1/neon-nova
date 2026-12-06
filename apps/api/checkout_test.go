package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestCheckoutContract(t *testing.T) {
	baseURL := os.Getenv("CHECKOUT_TEST_URL")
	if baseURL == "" {
		t.Skip("requiere API y PostgreSQL de prueba con el catálogo ficticio")
	}
	conn := os.Getenv("CHECKOUT_TEST_DATABASE_URL")
	if conn == "" {
		t.Fatal("falta CHECKOUT_TEST_DATABASE_URL de la base aislada")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	pool, err := pgxpool.New(ctx, conn)
	if err != nil {
		t.Fatal("configuración PostgreSQL de prueba inválida")
	}
	defer pool.Close()

	type result struct {
		Reference string  `json:"reference"`
		Total     float64 `json:"total"`
		Code      string  `json:"code"`
		Field     string  `json:"field"`
	}
	client := http.Client{Timeout: 10 * time.Second}
	submit := func(id, price string, quantity int, wantStatus int) result {
		t.Helper()
		body := fmt.Sprintf(`{"request_id":%q,"customer":"Cliente de prueba","phone":"1112345678","notes":"","delivery":"Retiro","payment":"Transferencia","lines":[{"productId":"lampara-led","variantId":"luz-calida","quantity":%d,"notes":"","price":%s}]}`, id, quantity, price)
		response, err := client.Post(baseURL+"/api/checkout", "application/json", strings.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		defer response.Body.Close()
		if response.StatusCode != wantStatus {
			t.Fatalf("HTTP %d, esperaba %d", response.StatusCode, wantStatus)
		}
		var receipt result
		if err := json.NewDecoder(response.Body).Decode(&receipt); err != nil {
			t.Fatal(err)
		}
		return receipt
	}
	countOrders := func(id string) int {
		t.Helper()
		var count int
		if err := pool.QueryRow(ctx, "SELECT count(*) FROM nn_orders WHERE id = $1", id).Scan(&count); err != nil {
			t.Fatal(err)
		}
		return count
	}

	newID := func() string {
		var id [16]byte
		rand.Read(id[:])
		id[6] = (id[6] & 0x0f) | 0x40
		id[8] = (id[8] & 0x3f) | 0x80
		return fmt.Sprintf("%x-%x-%x-%x-%x", id[:4], id[4:6], id[6:8], id[8:10], id[10:])
	}
	validID, staleID, invalidID := newID(), newID(), newID()

	first := submit(validID, "10500.50", 2, http.StatusCreated)
	if first.Reference == "" || first.Total != 21001 {
		t.Fatalf("recibo inesperado: %+v", first)
	}
	var status string
	var paid bool
	var items int
	if err := pool.QueryRow(ctx, `SELECT status, is_paid, (SELECT count(*) FROM nn_order_items WHERE order_id = o.id)
		FROM nn_orders o WHERE id = $1`, validID).Scan(&status, &paid, &items); err != nil {
		t.Fatal(err)
	}
	if status != "UNCONFIRMED" || paid || items != 1 {
		t.Fatalf("pedido persistido inesperado: %s, cobrado=%t, ítems=%d", status, paid, items)
	}

	if replay := submit(validID, "10500.5", 2, http.StatusOK); replay != first || countOrders(validID) != 1 {
		t.Fatalf("reintento inesperado: %+v", replay)
	}
	if conflict := submit(validID, "10500.50", 1, http.StatusConflict); conflict.Code != "ATTEMPT_CONFLICT" || countOrders(validID) != 1 {
		t.Fatalf("conflicto de intento inesperado: %+v", conflict)
	}
	if stale := submit(staleID, "10500.49", 2, http.StatusConflict); stale.Code != "CATALOG_CHANGED" || countOrders(staleID) != 0 {
		t.Fatalf("respuesta a precio desactualizado inesperada: %+v", stale)
	}
	if invalid := submit(invalidID, "10500.50", 0, http.StatusBadRequest); invalid.Code != "INVALID_CHECKOUT" ||
		invalid.Field != "lines[0].quantity" || countOrders(invalidID) != 0 {
		t.Fatalf("respuesta a cantidad inválida inesperada: %+v", invalid)
	}
}
