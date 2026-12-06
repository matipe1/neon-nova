package auth

import (
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/labstack/echo/v5"
	"golang.org/x/oauth2"
)

func TestGoogleAuthorizationBindsProofToBrowser(t *testing.T) {
	router := echo.New()
	config := &oauth2.Config{Endpoint: oauth2.Endpoint{AuthURL: "https://accounts.example.test/authorize"}}
	registerGoogleRoutes(router, config, nil, "admin", nil)

	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/auth/google", nil))
	response := recorder.Result()
	defer response.Body.Close()
	if response.StatusCode != http.StatusFound {
		t.Fatalf("inicio: HTTP %d", response.StatusCode)
	}
	location, err := response.Location()
	if err != nil {
		t.Fatal(err)
	}
	cookies := response.Cookies()
	if len(cookies) != 1 || !cookies[0].Secure || !cookies[0].HttpOnly {
		t.Fatal("la autorización necesita una cookie segura")
	}
	parts := strings.Split(cookies[0].Value, ".")
	if len(parts) != 3 || parts[0] == "" || parts[1] == "" || parts[2] == "" {
		t.Fatal("faltan valores que vinculan la autorización con la cookie")
	}
	proof := sha256.Sum256([]byte(parts[2]))
	query := location.Query()
	if query.Get("state") != parts[0] || query.Get("nonce") != parts[1] ||
		query.Get("code_challenge_method") != "S256" ||
		query.Get("code_challenge") != base64.RawURLEncoding.EncodeToString(proof[:]) {
		t.Fatal("los valores de autorización no corresponden a la cookie")
	}

	callback := httptest.NewRequest(http.MethodGet, callbackPath+"?state=otro&code=ficticio", nil)
	callback.AddCookie(cookies[0])
	rejected := httptest.NewRecorder()
	router.ServeHTTP(rejected, callback)
	if rejected.Code != http.StatusBadRequest {
		t.Fatalf("callback alterado: HTTP %d", rejected.Code)
	}
}
