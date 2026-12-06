package auth

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/labstack/echo/v5"
	"golang.org/x/oauth2"

	"github.com/matipe1/neon-nova/apps/api/internal/auth/db"
)

const (
	callbackPath = "/api/auth/google/callback"
	stateCookie  = "__Host-nn-google-state"
)

func Register(e *echo.Echo, clientID, clientSecret, webOrigin, adminSubject string, queries *db.Queries) bool {
	origin, err := url.Parse(webOrigin)
	if clientID == "" || clientSecret == "" || err != nil || origin == nil || origin.Scheme != "https" || origin.Hostname() == "" ||
		origin.User != nil || origin.Path != "" || origin.RawQuery != "" ||
		origin.ForceQuery || origin.Fragment != "" {
		return false
	}

	origin.Path = callbackPath
	redirectURI := origin.String()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	provider, err := oidc.NewProvider(ctx, "https://accounts.google.com")
	if err != nil {
		return false
	}

	config := &oauth2.Config{
		ClientID:     clientID,
		ClientSecret: clientSecret,
		RedirectURL:  redirectURI,
		Endpoint:     provider.Endpoint(),
		Scopes:       []string{oidc.ScopeOpenID, "email"},
	}
	verifier := provider.Verifier(&oidc.Config{ClientID: clientID})

	registerGoogleRoutes(e, config, verifier, adminSubject, queries)
	RegisterSessionRoutes(e, queries, adminSubject, webOrigin)
	return true
}

func registerGoogleRoutes(e *echo.Echo, config *oauth2.Config, verifier *oidc.IDTokenVerifier, adminSubject string, queries *db.Queries) {
	e.GET("/api/auth/google", func(c *echo.Context) error {
		noStore(c)
		state, nonce, proof := rand.Text(), rand.Text(), oauth2.GenerateVerifier()
		setState(c, strings.Join([]string{state, nonce, proof}, "."), 300)
		return c.Redirect(http.StatusFound, config.AuthCodeURL(state, oidc.Nonce(nonce), oauth2.S256ChallengeOption(proof)))
	})
	e.GET(callbackPath, func(c *echo.Context) error {
		return callback(c, config, verifier, adminSubject, queries)
	})
}

func RegisterSessionRoutes(e *echo.Echo, queries *db.Queries, adminSubject, webOrigin string) {
	e.GET("/api/auth/session", func(c *echo.Context) error {
		return currentSession(c, queries, adminSubject)
	})
	e.POST("/api/auth/logout", func(c *echo.Context) error {
		return logout(c, queries, webOrigin)
	})
}

func callback(c *echo.Context, config *oauth2.Config, verifier *oidc.IDTokenVerifier, adminSubject string, queries *db.Queries) error {
	noStore(c)
	cookie, err := c.Cookie(stateCookie)
	query := c.QueryParams()
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Intento de inicio de sesión inválido")
	}
	state := strings.Split(cookie.Value, ".")
	if len(state) != 3 || state[0] == "" || state[1] == "" || state[2] == "" ||
		subtle.ConstantTimeCompare([]byte(state[0]), []byte(query.Get("state"))) != 1 {
		return echo.NewHTTPError(http.StatusBadRequest, "Intento de inicio de sesión inválido")
	}

	setState(c, "", -1)
	code := query.Get("code")
	if query.Get("error") != "" || code == "" {
		return echo.NewHTTPError(http.StatusBadRequest, "Inicio de sesión incompleto")
	}

	ctx, cancel := context.WithTimeout(c.Request().Context(), 5*time.Second)
	defer cancel()

	subject, err := googleSubject(ctx, config, verifier, code, state[1], state[2])
	if err != nil {
		return echo.NewHTTPError(http.StatusBadGateway, "No se pudo verificar la identidad con Google")
	}
	if subject != adminSubject {
		return echo.NewHTTPError(http.StatusForbidden, "Cuenta sin acceso al panel")
	}

	return createSession(c, queries, subject)
}

func setState(c *echo.Context, value string, maxAge int) {
	c.SetCookie(&http.Cookie{
		Name: stateCookie, Value: value, Path: "/", MaxAge: maxAge,
		Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode,
	})
}

func noStore(c *echo.Context) {
	c.Response().Header().Set("Cache-Control", "no-store")
}
