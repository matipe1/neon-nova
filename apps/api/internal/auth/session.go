package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/auth/db"
)

const (
	sessionCookie   = "__Host-nn-panel-session"
	sessionDuration = 8 * time.Hour
)

func createSession(c *echo.Context, queries *db.Queries, subject string) error {
	token := rand.Text()
	hash := sha256.Sum256([]byte(token))
	expiresAt := time.Now().Add(sessionDuration)

	err := queries.CreateSession(c.Request().Context(), db.CreateSessionParams{
		TokenHash:     hash[:],
		GoogleSubject: subject,
		ExpiresAt:     pgtype.Timestamptz{Time: expiresAt, Valid: true},
	})
	if err != nil {
		c.Logger().Error("no se pudo crear la sesión del panel",
			"request_id", c.Response().Header().Get(echo.HeaderXRequestID),
			"error", err,
		)
		return echo.NewHTTPError(http.StatusInternalServerError, "No se pudo iniciar sesión")
	}

	c.SetCookie(&http.Cookie{
		Name:     sessionCookie,
		Value:    token,
		Path:     "/",
		Expires:  expiresAt,
		MaxAge:   int(sessionDuration / time.Second),
		Secure:   true,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
	return c.Redirect(http.StatusSeeOther, "/panel")
}

func currentSession(c *echo.Context, queries *db.Queries, adminSubject string) error {
	role, err := panelRole(c, queries, adminSubject)
	if err != nil {
		return err
	}

	return c.JSON(http.StatusOK, struct {
		Role string `json:"role"`
	}{Role: role})
}

func panelRole(c *echo.Context, queries *db.Queries, adminSubject string) (string, error) {
	noStore(c)

	cookie, err := c.Cookie(sessionCookie)
	if err != nil || cookie.Value == "" {
		return "", echo.NewHTTPError(http.StatusUnauthorized, "Sesión requerida")
	}

	hash := sha256.Sum256([]byte(cookie.Value))
	session, err := queries.GetActiveSession(c.Request().Context(), hash[:])
	if errors.Is(err, pgx.ErrNoRows) {
		return "", echo.NewHTTPError(http.StatusUnauthorized, "Sesión requerida")
	}
	if err != nil {
		c.Logger().Error("no se pudo consultar la sesión del panel",
			"request_id", c.Response().Header().Get(echo.HeaderXRequestID),
			"error", err,
		)
		return "", echo.NewHTTPError(http.StatusInternalServerError, "No se pudo consultar la sesión")
	}
	if session.GoogleSubject != adminSubject {
		return "", echo.NewHTTPError(http.StatusForbidden, "Cuenta sin acceso al panel")
	}

	return "admin", nil
}

const (
	OrdersRead          = "orders:read"
	OrdersWrite         = "orders:write"
	OrdersPaymentsWrite = "orders:payments:write"
)

func RequirePermission(queries *db.Queries, adminSubject, permission string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			role, err := panelRole(c, queries, adminSubject)
			if err != nil {
				return err
			}
			if role != "admin" || (permission != OrdersRead && permission != OrdersWrite && permission != OrdersPaymentsWrite) {
				return echo.NewHTTPError(http.StatusForbidden, "Permiso insuficiente")
			}
			return next(c)
		}
	}
}

func logout(c *echo.Context, queries *db.Queries, webOrigin string) error {
	noStore(c)

	if c.Request().Header.Get("Origin") != webOrigin {
		return echo.NewHTTPError(http.StatusForbidden, "Origen no autorizado")
	}

	cookie, err := c.Cookie(sessionCookie)
	if err == nil && cookie.Value != "" {
		hash := sha256.Sum256([]byte(cookie.Value))
		if err := queries.RevokeSession(c.Request().Context(), hash[:]); err != nil {
			c.Logger().Error("no se pudo revocar la sesión del panel",
				"request_id", c.Response().Header().Get(echo.HeaderXRequestID),
				"error", err,
			)
			return echo.NewHTTPError(http.StatusInternalServerError, "No se pudo cerrar sesión")
		}
	}

	c.SetCookie(&http.Cookie{
		Name:     sessionCookie,
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		Secure:   true,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	})
	return c.NoContent(http.StatusNoContent)
}

func RequireOrigin(origin string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c *echo.Context) error {
			if c.Request().Header.Get("Origin") != origin {
				return echo.NewHTTPError(http.StatusForbidden, "Origen no autorizado")
			}
			return next(c)
		}
	}
}
