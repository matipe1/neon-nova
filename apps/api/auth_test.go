package main

import (
	"net/http"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"
)

func TestPanelRejectsUnauthenticatedRequests(t *testing.T) {
	baseURL := os.Getenv("PANEL_TEST_URL")
	if baseURL == "" {
		t.Skip("PANEL_TEST_URL apunta a una API de prueba")
	}

	client := http.Client{
		Timeout: 5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}

	for _, test := range []struct {
		name string
		path string
		want int
	}{
		{"sesión ausente", "/api/auth/session", http.StatusUnauthorized},
		{"callback sin intento de login", "/api/auth/google/callback?code=test", http.StatusBadRequest},
	} {
		t.Run(test.name, func(t *testing.T) {
			response, err := client.Get(baseURL + test.path)
			if err != nil {
				t.Fatal(err)
			}
			defer response.Body.Close()

			if response.StatusCode != test.want {
				t.Fatalf("HTTP %d, esperaba %d", response.StatusCode, test.want)
			}
			for _, cookie := range response.Cookies() {
				if cookie.MaxAge >= 0 && cookie.Value != "" {
					t.Fatalf("la solicitud rechazada creó la cookie %q", cookie.Name)
				}
			}
		})
	}
}

func TestPanelStartsGoogleLogin(t *testing.T) {
	baseURL := os.Getenv("PANEL_TEST_URL")
	if baseURL == "" {
		t.Skip("PANEL_TEST_URL apunta a una API de prueba con Google configurado")
	}

	client := http.Client{
		Timeout: 5 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	response, err := client.Get(baseURL + "/api/auth/google")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusFound {
		t.Fatalf("HTTP %d, esperaba 302", response.StatusCode)
	}

	location, err := response.Location()
	if err != nil {
		t.Fatal(err)
	}
	query := location.Query()
	if location.Scheme != "https" || location.Host != "accounts.google.com" ||
		query.Get("scope") != "openid email" || query.Get("response_type") != "code" ||
		query.Get("client_id") == "" {
		t.Fatal("redirección OIDC incompleta")
	}
	redirect, err := url.Parse(query.Get("redirect_uri"))
	if err != nil || redirect.Scheme != "https" || redirect.Hostname() == "" ||
		redirect.Path != "/api/auth/google/callback" {
		t.Fatal("callback OIDC inválido")
	}

	cookies := response.Cookies()
	if len(cookies) != 1 || query.Get("state") == "" || !strings.HasPrefix(cookies[0].Value, query.Get("state")+".") ||
		query.Get("code_challenge_method") != "S256" || query.Get("code_challenge") == "" || query.Get("nonce") == "" ||
		!cookies[0].Secure || !cookies[0].HttpOnly || cookies[0].SameSite != http.SameSiteLaxMode ||
		cookies[0].MaxAge <= 0 {
		t.Fatal("el estado OIDC debe estar vinculado a una cookie temporal segura")
	}
}
