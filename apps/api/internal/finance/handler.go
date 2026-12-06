package finance

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/finance/db"
)

var amountPattern = regexp.MustCompile(`^[0-9]{1,10}(\.[0-9]{1,2})?$`)

func Read(query func(context.Context) ([]byte, error)) echo.HandlerFunc {
	return func(c *echo.Context) error {
		rows, err := query(c.Request().Context())
		if err != nil {
			return databaseError(c, err)
		}
		return c.JSONBlob(http.StatusOK, rows)
	}
}

func Create(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var input struct {
			RequestID   string      `json:"request_id"`
			CategoryID  string      `json:"category_id"`
			Type        string      `json:"type"`
			Description string      `json:"description"`
			Amount      json.Number `json:"amount"`
			Date        string      `json:"date"`
		}
		decoder := json.NewDecoder(http.MaxBytesReader(c.Response(), c.Request().Body, 8<<10))
		decoder.DisallowUnknownFields()
		if decoder.Decode(&input) != nil || decoder.Decode(new(json.RawMessage)) != io.EOF {
			return echo.NewHTTPError(http.StatusBadRequest, "Movimiento inválido")
		}
		var args db.CreateTransactionParams
		date, err := time.Parse(time.DateOnly, input.Date)
		args.Description = strings.TrimSpace(input.Description)
		if err != nil || args.ID.Scan(input.RequestID) != nil || !args.ID.Valid ||
			args.CategoryID.Scan(input.CategoryID) != nil || !args.CategoryID.Valid ||
			!amountPattern.MatchString(string(input.Amount)) || strings.Trim(string(input.Amount), "0.") == "" ||
			args.Amount.Scan(string(input.Amount)) != nil || args.Description == "" || len(args.Description) > 500 ||
			(input.Type != "INCOME" && input.Type != "OUTCOME") {
			return echo.NewHTTPError(http.StatusBadRequest, "Datos de movimiento inválidos")
		}
		args.Date, args.Type = pgtype.Date{Time: date, Valid: true}, input.Type
		ctx := c.Request().Context()
		rows, err := queries.CreateTransaction(ctx, args)
		if err != nil {
			return databaseError(c, err)
		}
		if rows == 0 {
			return echo.NewHTTPError(http.StatusBadRequest, "Categoría no disponible para ese tipo de movimiento")
		}

		saved, err := queries.GetTransaction(ctx, input.RequestID)
		if err != nil {
			return databaseError(c, err)
		}
		return c.JSONBlob(http.StatusCreated, saved)
	}
}

func Void(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var id pgtype.UUID
		if id.Scan(c.Param("transactionId")) != nil || !id.Valid {
			return echo.NewHTTPError(http.StatusBadRequest, "Solo se pueden anular movimientos manuales")
		}
		rows, err := queries.VoidTransaction(c.Request().Context(), id)
		if err != nil {
			return databaseError(c, err)
		}
		if rows == 0 {
			return echo.NewHTTPError(http.StatusNotFound, "Movimiento manual no encontrado")
		}
		return c.NoContent(http.StatusNoContent)
	}
}

func databaseError(c *echo.Context, err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return echo.NewHTTPError(http.StatusConflict, "Ya existe un movimiento con esa referencia")
	}
	c.Logger().Error("operación financiera fallida", "request_id", c.Response().Header().Get(echo.HeaderXRequestID), "error", err)
	return echo.NewHTTPError(http.StatusInternalServerError, "No se pudo completar la operación financiera")
}
