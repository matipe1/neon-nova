package customers

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/customers/db"
)

var (
	phonePattern = regexp.MustCompile(`^\+?[0-9 ().-]+$`)
	nonDigit     = regexp.MustCompile(`[^0-9]`)
)

func List(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		result, err := queries.ListCustomers(c.Request().Context())
		if err != nil {
			return databaseError(c, err)
		}
		return c.JSONBlob(http.StatusOK, result)
	}
}

func History(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		result, err := queries.ListCustomerOrders(c.Request().Context())
		if err != nil {
			return databaseError(c, err)
		}
		return c.JSONBlob(http.StatusOK, result)
	}
}

func Save(queries *db.Queries, create bool) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var input struct {
			FirstName string      `json:"first_name"`
			LastName  pgtype.Text `json:"last_name"`
			Phone     string      `json:"phone"`
			Type      string      `json:"type"`
			Age       pgtype.Int4 `json:"age"`
			Address   pgtype.Text `json:"address"`
			Notes     pgtype.Text `json:"notes"`
			Alias     pgtype.Text `json:"alias"`
		}
		decoder := json.NewDecoder(http.MaxBytesReader(c.Response(), c.Request().Body, 24<<10))
		decoder.DisallowUnknownFields()
		if decoder.Decode(&input) != nil || decoder.Decode(new(json.RawMessage)) != io.EOF {
			return echo.NewHTTPError(http.StatusBadRequest, "Cliente inválido")
		}
		input.FirstName = strings.TrimSpace(input.FirstName)
		input.Phone = strings.TrimSpace(input.Phone)
		digits := nonDigit.ReplaceAllString(input.Phone, "")
		if input.FirstName == "" || len(input.FirstName) > 180 || !phonePattern.MatchString(input.Phone) || len(input.Phone) > 60 ||
			len(digits) < 7 || len(digits) > 15 || (input.Type != "PARTICULAR" && input.Type != "RESELLER") ||
			(input.Age.Valid && (input.Age.Int32 < 0 || input.Age.Int32 > 130)) {
			return echo.NewHTTPError(http.StatusBadRequest, "Datos de cliente inválidos")
		}
		ctx := c.Request().Context()
		if create {
			id, err := queries.CreateCustomer(ctx, db.CreateCustomerParams{
				FirstName: input.FirstName, LastName: input.LastName, Phone: input.Phone, Type: input.Type,
				Age: input.Age, Address: input.Address, Notes: input.Notes, Alias: input.Alias,
			})
			if err != nil {
				return databaseError(c, err)
			}
			return c.JSON(http.StatusCreated, struct {
				ID string `json:"id"`
			}{ID: id})
		}
		var id pgtype.UUID
		if id.Scan(c.Param("customerId")) != nil || !id.Valid {
			return echo.NewHTTPError(http.StatusBadRequest, "Identificador de cliente inválido")
		}
		rows, err := queries.UpdateCustomer(ctx, db.UpdateCustomerParams{
			ID: id, FirstName: input.FirstName, LastName: input.LastName, Phone: input.Phone, Type: input.Type,
			Age: input.Age, Address: input.Address, Notes: input.Notes, Alias: input.Alias,
		})
		if err != nil {
			return databaseError(c, err)
		}
		if rows == 0 {
			return echo.NewHTTPError(http.StatusNotFound, "Cliente activo no encontrado")
		}
		return c.JSON(http.StatusOK, struct {
			ID string `json:"id"`
		}{ID: c.Param("customerId")})
	}
}

func Archive(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var id pgtype.UUID
		if id.Scan(c.Param("customerId")) != nil || !id.Valid {
			return echo.NewHTTPError(http.StatusBadRequest, "Identificador de cliente inválido")
		}
		rows, err := queries.ArchiveCustomer(c.Request().Context(), id)
		if err != nil {
			return databaseError(c, err)
		}
		if rows == 0 {
			return echo.NewHTTPError(http.StatusNotFound, "Cliente no encontrado")
		}
		return c.NoContent(http.StatusNoContent)
	}
}

func databaseError(c *echo.Context, err error) error {
	var database *pgconn.PgError
	if errors.As(err, &database) && database.Code == "23505" {
		return echo.NewHTTPError(http.StatusConflict, "Ya existe un cliente con ese teléfono")
	}
	c.Logger().Error("operación de clientes fallida", "request_id", c.Response().Header().Get(echo.HeaderXRequestID), "error", err)
	return echo.NewHTTPError(http.StatusInternalServerError, "No se pudo completar la operación de clientes")
}
