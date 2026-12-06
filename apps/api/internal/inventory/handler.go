package inventory

import (
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/inventory/db"
)

var decimal = regexp.MustCompile(`^-?[0-9]{1,10}(\.[0-9]{1,6})?$`)

func validKind(kind string) bool {
	return kind == "filaments" || kind == "supplies"
}

func readInput(c *echo.Context, target any) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(c.Response(), c.Request().Body, 16<<10))
	decoder.DisallowUnknownFields()
	return decoder.Decode(target) == nil && decoder.Decode(new(json.RawMessage)) == io.EOF
}

func number(input json.Number, negative bool, target *pgtype.Numeric) bool {
	return decimal.MatchString(string(input)) && (negative || !strings.HasPrefix(string(input), "-")) &&
		target.Scan(string(input)) == nil && target.Valid
}

func stamp(value time.Time) pgtype.Timestamptz {
	return pgtype.Timestamptz{Time: value, Valid: !value.IsZero()}
}

func List(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		kind := c.Param("kind")
		if !validKind(kind) {
			return echo.NewHTTPError(http.StatusNotFound, "Tipo de material no encontrado")
		}
		data, err := queries.ListMaterials(c.Request().Context(), kind)
		if err != nil {
			return databaseError(c, err)
		}
		return c.JSONBlob(http.StatusOK, data)
	}
}

func Save(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		kind := c.Param("kind")
		var input struct {
			Name       string      `json:"name"`
			Brand      string      `json:"brand"`
			Type       string      `json:"type"`
			Color      string      `json:"color"`
			Unit       string      `json:"unit"`
			Cost       json.Number `json:"cost"`
			Stock      json.Number `json:"stock"`
			LowStock   json.Number `json:"low_stock"`
			ExpectedAt time.Time   `json:"expected_at"`
		}
		var args db.SaveMaterialParams
		if !validKind(kind) || args.ID.Scan(c.Param("materialId")) != nil || !args.ID.Valid || !readInput(c, &input) ||
			!number(input.Cost, false, &args.UnitCost) || !number(input.Stock, false, &args.Stock) ||
			!number(input.LowStock, false, &args.LowStock) {
			return echo.NewHTTPError(http.StatusBadRequest, "Material inválido")
		}
		args.Kind, args.Name, args.Unit = kind, strings.TrimSpace(input.Name), input.Unit
		if kind == "filaments" {
			input.Brand, input.Type, input.Color = strings.TrimSpace(input.Brand), strings.TrimSpace(input.Type), strings.TrimSpace(input.Color)
			if input.Brand == "" || input.Type == "" || input.Color == "" {
				return echo.NewHTTPError(http.StatusBadRequest, "Ingresá marca, tipo y color del filamento")
			}
			args.Name, args.Unit = strings.Join([]string{input.Brand, input.Type, input.Color}, " "), "grams"
			args.Brand = pgtype.Text{String: input.Brand, Valid: true}
			args.MaterialType = pgtype.Text{String: input.Type, Valid: true}
			args.Color = pgtype.Text{String: input.Color, Valid: true}
		}
		if args.Name == "" || len(args.Name) > 180 || (args.Unit != "unit" && args.Unit != "grams" && args.Unit != "ml") {
			return echo.NewHTTPError(http.StatusBadRequest, "Nombre o unidad inválidos")
		}
		args.ExpectedAt = stamp(input.ExpectedAt)
		count, err := queries.SaveMaterial(c.Request().Context(), args)
		return finishWrite(c, count, err)
	}
}

func Adjust(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var args db.AdjustMaterialStockParams
		args.Kind = c.Param("kind")
		var input struct {
			Delta      json.Number `json:"delta"`
			ExpectedAt time.Time   `json:"expected_at"`
		}
		if !validKind(args.Kind) || args.ID.Scan(c.Param("materialId")) != nil || !args.ID.Valid ||
			!readInput(c, &input) || input.ExpectedAt.IsZero() || !number(input.Delta, true, &args.Delta) ||
			strings.Trim(string(input.Delta), "-0.") == "" {
			return echo.NewHTTPError(http.StatusBadRequest, "Ajuste de stock inválido")
		}
		args.ExpectedAt = stamp(input.ExpectedAt)
		count, err := queries.AdjustMaterialStock(c.Request().Context(), args)
		return finishWrite(c, count, err)
	}
}

func Archive(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var args db.ArchiveMaterialParams
		args.Kind = c.Param("kind")
		if !validKind(args.Kind) || args.ID.Scan(c.Param("materialId")) != nil || !args.ID.Valid {
			return echo.NewHTTPError(http.StatusBadRequest, "Material inválido")
		}
		count, err := queries.ArchiveMaterial(c.Request().Context(), args)
		return finishWrite(c, count, err)
	}
}

func finishWrite(c *echo.Context, count int64, err error) error {
	if err != nil {
		return databaseError(c, err)
	}
	if count == 0 {
		return echo.NewHTTPError(http.StatusConflict, "El material cambió o el stock es insuficiente")
	}
	return c.NoContent(http.StatusNoContent)
}

func databaseError(c *echo.Context, err error) error {
	c.Logger().Error("operación de materiales fallida", "request_id", c.Response().Header().Get(echo.HeaderXRequestID), "error", err)
	return echo.NewHTTPError(http.StatusInternalServerError, "No se pudo completar la operación de inventario")
}
