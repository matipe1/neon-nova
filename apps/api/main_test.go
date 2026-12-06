package main

import (
	"net/http"
	"net/http/httptest"
	"testing"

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
