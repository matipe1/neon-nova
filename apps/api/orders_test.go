package main

import (
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

func TestOrderListRequiresSession(t *testing.T) {
	baseURL := os.Getenv("PANEL_TEST_URL")
	if baseURL == "" {
		t.Skip("PANEL_TEST_URL debe apuntar a una API de prueba")
	}

	client := http.Client{
		Timeout: 5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}

	endpoint := strings.TrimRight(baseURL, "/") + "/api/admin/orders?status=UNCONFIRMED"
	response, err := client.Get(endpoint)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusUnauthorized {
		t.Fatalf("esperaba HTTP 401 sin sesión, obtuve %d", response.StatusCode)
	}
}
