package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/matipe1/neon-nova/apps/api/internal/catalog"
)

func TestCatalogReturnsOK(t *testing.T) {
	e := echo.New()
	e.GET("/api/catalog", catalog.List)

	req := httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	rec := httptest.NewRecorder()

	e.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("esperaba HTTP 200, obtuve %d", rec.Code)
	}
}

func TestDeployedCatalogUsesPostgres(t *testing.T) {
	baseURL := os.Getenv("CATALOG_TEST_URL")
	if baseURL == "" {
		t.Skip("CATALOG_TEST_URL apunta al entorno de prueba")
	}

	client := http.Client{Timeout: 15 * time.Second}
	resp, err := client.Get(baseURL + "/api/catalog")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("esperaba HTTP 200, obtuve %d", resp.StatusCode)
	}

	var body struct {
		Categories []struct {
			Name string `json:"name"`
		} `json:"categories"`
		Products []struct {
			Slug string `json:"slug"`
		} `json:"products"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}

	if len(body.Categories) != 1 || body.Categories[0].Name != "Hogar piloto" {
		t.Fatalf("esperaba la categoría Hogar piloto, obtuve %+v", body.Categories)
	}
	if len(body.Products) != 1 || body.Products[0].Slug != "lampara-led" {
		t.Fatalf("esperaba solo lampara-led, obtuve %+v", body.Products)
	}
}
