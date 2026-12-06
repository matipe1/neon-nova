package catalog

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"unicode"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"
	"golang.org/x/text/unicode/norm"

	"github.com/matipe1/neon-nova/apps/api/internal/catalog/db"
)

var slugSeparators = regexp.MustCompile(`[^a-z0-9]+`)

func adminDecode(c *echo.Context, input any) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(c.Response(), c.Request().Body, 4<<20))
	decoder.DisallowUnknownFields()
	return decoder.Decode(input) == nil && decoder.Decode(new(json.RawMessage)) == io.EOF
}

func ListAdmin(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		result, err := queries.GetAdminCatalog(c.Request().Context())
		if err != nil {
			return catalogWriteError(c, err)
		}
		return c.JSONBlob(http.StatusOK, result)
	}
}

func SaveProduct(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var input struct {
			ID         string          `json:"id"`
			Slug       string          `json:"slug"`
			CategoryID *string         `json:"category_id"`
			Published  bool            `json:"published"`
			ExpectedAt *string         `json:"expected_at"`
			Create     bool            `json:"create"`
			Data       json.RawMessage `json:"data"`
			Stock      []struct {
				VariantID string `json:"variant_id"`
				Available int32  `json:"available"`
				Expected  int32  `json:"expected"`
			} `json:"stock"`
		}
		if !adminDecode(c, &input) || input.ID != c.Param("productId") || input.ID == "" || len(input.ID) > 180 ||
			len(input.Stock) > 101 || (input.Published && input.CategoryID == nil) {
			return echo.NewHTTPError(http.StatusBadRequest, "Producto inválido")
		}
		var category pgtype.UUID
		if input.CategoryID != nil && (category.Scan(*input.CategoryID) != nil || !category.Valid) {
			return echo.NewHTTPError(http.StatusBadRequest, "Categoría inválida")
		}
		var data struct {
			Name        string   `json:"name"`
			Fulfillment string   `json:"fulfillment"`
			ArchivedAt  *string  `json:"archived_at"`
			SalePrice   float64  `json:"sale_price"`
			Images      []string `json:"images"`
			Variants    []struct {
				ID          string  `json:"id"`
				Name        string  `json:"name"`
				Price       float64 `json:"price"`
				Fulfillment string  `json:"fulfillment"`
			} `json:"variants"`
		}
		if json.Unmarshal(input.Data, &data) != nil || len(strings.TrimSpace(data.Name)) == 0 || len(data.Name) > 240 ||
			len(data.Variants) > 100 || len(data.Images) > 3 || data.SalePrice < 0 ||
			!validFulfillment(data.Fulfillment) ||
			(input.Published && (data.ArchivedAt != nil || (data.SalePrice <= 0 && len(data.Variants) == 0))) {
			return echo.NewHTTPError(http.StatusBadRequest, "Producto inválido")
		}
		variants := make(map[string]bool, len(data.Variants))
		for _, variant := range data.Variants {
			if variant.ID == "" || len(variant.ID) > 180 || variants[variant.ID] ||
				strings.TrimSpace(variant.Name) == "" || variant.Price <= 0 || !validFulfillment(variant.Fulfillment) {
				return echo.NewHTTPError(http.StatusBadRequest, "Presentación inválida")
			}
			variants[variant.ID] = true
		}
		stockKeys := make(map[string]bool, len(input.Stock))
		for _, stock := range input.Stock {
			if stockKeys[stock.VariantID] || stock.Available < 0 || stock.Expected < 0 ||
				(stock.VariantID != "" && !variants[stock.VariantID]) {
				return echo.NewHTTPError(http.StatusBadRequest, "Stock inválido")
			}
			stockKeys[stock.VariantID] = true
		}
		for _, image := range data.Images {
			if !validImage(image) {
				return echo.NewHTTPError(http.StatusBadRequest, "Imagen inválida")
			}
		}
		var fields map[string]json.RawMessage
		if err := json.Unmarshal(input.Data, &fields); err != nil {
			return catalogWriteError(c, err)
		}
		if data.Variants == nil {
			fields["variants"] = json.RawMessage("[]")
		}
		details, err := json.Marshal(fields)
		if err != nil {
			return catalogWriteError(c, err)
		}
		input.Data = details
		input.Slug = strings.Trim(slugSeparators.ReplaceAllString(strings.Map(func(r rune) rune {
			if unicode.Is(unicode.Mn, r) {
				return -1
			}
			return r
		}, norm.NFD.String(strings.ToLower(data.Name))), "-"), "-")
		if input.Slug == "" {
			return echo.NewHTTPError(http.StatusBadRequest, "NN_INVALID_PRODUCT_NAME")
		}
		payload, err := json.Marshal(input)
		if err != nil {
			return catalogWriteError(c, err)
		}
		result, err := queries.SaveAdminProduct(c.Request().Context(), payload)
		if err != nil {
			return catalogWriteError(c, err)
		}
		switch result {
		case "saved":
			return c.NoContent(http.StatusNoContent)
		case "not_found":
			return echo.NewHTTPError(http.StatusNotFound, "Producto no encontrado")
		default:
			return echo.NewHTTPError(http.StatusConflict, "El producto cambió. Volvé a cargarlo.")
		}
	}
}

func validFulfillment(mode string) bool {
	return mode == "" || mode == "MADE_TO_ORDER" || mode == "STOCK_ONLY"
}

func validImage(image string) bool {
	if strings.HasPrefix(image, "data:image/jpeg;base64,") || strings.HasPrefix(image, "data:image/png;base64,") ||
		strings.HasPrefix(image, "data:image/webp;base64,") {
		return true
	}
	value, err := url.Parse(image)
	return err == nil && value.Scheme == "https" && value.Hostname() != "" && value.User == nil
}

func SaveCategory(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var input struct {
			ID        string  `json:"id"`
			Name      string  `json:"name"`
			Image     *string `json:"image"`
			Published bool    `json:"published"`
		}
		var id pgtype.UUID
		if !adminDecode(c, &input) || input.ID != c.Param("categoryId") ||
			id.Scan(input.ID) != nil || !id.Valid || strings.TrimSpace(input.Name) == "" || len(input.Name) > 100 ||
			(input.Image != nil && !validImage(*input.Image)) {
			return echo.NewHTTPError(http.StatusBadRequest, "Categoría inválida")
		}
		image := pgtype.Text{}
		if input.Image != nil {
			image = pgtype.Text{String: *input.Image, Valid: true}
		}
		if err := queries.SaveAdminCategory(c.Request().Context(), db.SaveAdminCategoryParams{
			ID: id, Name: strings.TrimSpace(input.Name), Image: image, Published: input.Published,
		}); err != nil {
			return catalogWriteError(c, err)
		}
		return c.NoContent(http.StatusNoContent)
	}
}

func DeleteCategory(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var id pgtype.UUID
		if id.Scan(c.Param("categoryId")) != nil || !id.Valid {
			return echo.NewHTTPError(http.StatusBadRequest, "Categoría inválida")
		}
		count, err := queries.DeleteAdminCategory(c.Request().Context(), id)
		if err != nil {
			return catalogWriteError(c, err)
		}
		if count == 0 {
			return echo.NewHTTPError(http.StatusNotFound, "Categoría no encontrada")
		}
		return c.NoContent(http.StatusNoContent)
	}
}

func catalogWriteError(c *echo.Context, err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch {
		case pgErr.Code == "23505":
			return echo.NewHTTPError(http.StatusConflict, "Ya existe un registro con ese nombre")
		case pgErr.Code == "23503":
			return echo.NewHTTPError(http.StatusBadRequest, "La categoría seleccionada no existe")
		case pgErr.Code == "P0001" && pgErr.Message == "catalog_stock_changed":
			return echo.NewHTTPError(http.StatusConflict, "El stock cambió. Volvé a cargar el producto.")
		}
	}
	c.Logger().Error("operación de catálogo fallida", "request_id", c.Response().Header().Get(echo.HeaderXRequestID), "error", err)
	return echo.NewHTTPError(http.StatusInternalServerError, "No se pudo guardar o consultar el catálogo")
}
