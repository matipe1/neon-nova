package orders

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

	"github.com/matipe1/neon-nova/apps/api/internal/orders/db"
)

var pricePattern = regexp.MustCompile(`^[0-9]{1,10}(\.[0-9]{1,2})?$`)

type orderLine struct {
	ProductID     string `json:"product_id"`
	VariantID     string `json:"variant_id"`
	ItemName      string `json:"item_name"`
	Quantity      int    `json:"quantity"`
	UnitSalePrice string `json:"unit_sale_price"`
	Notes         string `json:"notes"`
}

type budget struct {
	Version       int32       `json:"version"`
	InternalNotes string      `json:"internal_notes"`
	Items         []orderLine `json:"items"`
}

func (b *budget) valid() bool {
	if len(b.Items) < 1 || len(b.Items) > 100 || len(b.InternalNotes) > 4000 {
		return false
	}
	for index := range b.Items {
		line := &b.Items[index]
		line.ItemName = strings.TrimSpace(line.ItemName)
		if line.ItemName == "" || len(line.ItemName) > 240 || line.Quantity < 1 || line.Quantity > 99 ||
			!pricePattern.MatchString(line.UnitSalePrice) || strings.Trim(line.UnitSalePrice, "0.") == "" ||
			len(line.ProductID) > 180 || len(line.VariantID) > 180 || len(line.Notes) > 1000 ||
			(line.ProductID == "" && line.VariantID != "") {
			return false
		}
	}
	return true
}

func decode(c *echo.Context, value any) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(c.Response(), c.Request().Body, 128<<10))
	decoder.DisallowUnknownFields()
	return decoder.Decode(value) == nil && decoder.Decode(new(json.RawMessage)) == io.EOF
}

func CreateManual(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var input struct {
			budget
			RequestID     string `json:"request_id"`
			CustomerName  string `json:"customer_name"`
			CustomerPhone string `json:"customer_phone"`
			Status        string `json:"status"`
		}
		if !decode(c, &input) || !input.budget.valid() || (input.Status != "BUDGETED" && input.Status != "CONFIRMED") {
			return echo.NewHTTPError(http.StatusBadRequest, "Pedido manual inválido")
		}
		input.CustomerName = strings.TrimSpace(input.CustomerName)
		input.CustomerPhone = strings.TrimSpace(input.CustomerPhone)
		var id pgtype.UUID
		if id.Scan(input.RequestID) != nil || !id.Valid || input.CustomerName == "" || len(input.CustomerName) > 180 ||
			input.CustomerPhone == "" || len(input.CustomerPhone) > 60 {
			return echo.NewHTTPError(http.StatusBadRequest, "Datos de contacto o referencia inválidos")
		}
		payload, err := json.Marshal(input)
		if err != nil {
			return storageError(c, err)
		}
		raw, err := queries.CreateManualOrder(c.Request().Context(), payload)
		if err != nil {
			return orderWriteError(c, err)
		}
		var result struct {
			ID        string `json:"id"`
			Reference string `json:"reference"`
			Created   bool   `json:"created"`
			Conflict  bool   `json:"conflict,omitempty"`
		}
		if err := json.Unmarshal(raw, &result); err != nil {
			return storageError(c, err)
		}
		if result.Conflict {
			return echo.NewHTTPError(http.StatusConflict, "La referencia de solicitud ya está en uso")
		}
		status := http.StatusOK
		if result.Created {
			status = http.StatusCreated
		}
		return c.JSON(status, result)
	}
}

func UpdateBudget(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var id pgtype.UUID
		var input budget
		if id.Scan(c.Param("orderId")) != nil || !id.Valid || !decode(c, &input) || input.Version < 1 || !input.valid() {
			return echo.NewHTTPError(http.StatusBadRequest, "Presupuesto inválido")
		}
		payload, err := json.Marshal(input)
		if err != nil {
			return storageError(c, err)
		}
		result, err := queries.UpdateOrderBudget(c.Request().Context(), db.UpdateOrderBudgetParams{OrderID: id, Payload: payload})
		if err != nil {
			return storageError(c, err)
		}
		switch result {
		case "updated":
			return c.JSON(http.StatusOK, struct {
				Status  string `json:"status"`
				Version int32  `json:"version"`
			}{Status: "BUDGETED", Version: input.Version + 1})
		case "not_found":
			return echo.NewHTTPError(http.StatusNotFound, "Pedido no encontrado")
		default:
			return echo.NewHTTPError(http.StatusConflict, "El pedido cambió o ya no admite un presupuesto")
		}
	}
}

func ChangeStatus(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var id pgtype.UUID
		var input struct {
			Version   int32           `json:"version"`
			Status    string          `json:"status"`
			Materials []materialUsage `json:"materials"`
		}
		if id.Scan(c.Param("orderId")) != nil || !id.Valid || !decode(c, &input) || input.Version < 1 {
			return echo.NewHTTPError(http.StatusBadRequest, "Cambio de estado inválido")
		}
		switch input.Status {
		case "CONFIRMED", "REJECTED", "COMPLETED", "CANCELLED":
		default:
			return echo.NewHTTPError(http.StatusBadRequest, "Estado inválido")
		}
		ctx := c.Request().Context()
		var result string
		var err error
		if input.Status == "COMPLETED" {
			if input.Materials == nil || !validMaterials(input.Materials) {
				return echo.NewHTTPError(http.StatusBadRequest, "Indicá los materiales consumidos o una lista vacía")
			}
			var materials []byte
			materials, err = json.Marshal(input.Materials)
			if err == nil {
				result, err = queries.CompleteOrder(ctx, db.CompleteOrderParams{
					OrderID: id, Version: input.Version, Materials: materials,
				})
			}
		} else {
			if input.Materials != nil {
				return echo.NewHTTPError(http.StatusBadRequest, "Los materiales se registran al finalizar")
			}
			result, err = queries.ChangeOrderStatus(ctx, db.ChangeOrderStatusParams{
				OrderID: id, Version: input.Version, Status: input.Status,
			})
		}
		if err != nil {
			return orderWriteError(c, err)
		}
		switch result {
		case "updated":
			return c.JSON(http.StatusOK, struct {
				Status  string `json:"status"`
				Version int32  `json:"version"`
			}{Status: input.Status, Version: input.Version + 1})
		case "not_found":
			return echo.NewHTTPError(http.StatusNotFound, "Pedido no encontrado")
		default:
			return echo.NewHTTPError(http.StatusConflict, "El pedido cambió o la transición es inválida")
		}
	}
}

func orderWriteError(c *echo.Context, err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "P0001" {
		switch pgErr.Message {
		case "insufficient_order_stock":
			return echo.NewHTTPError(http.StatusConflict, "Stock insuficiente para confirmar el pedido")
		case "insufficient_order_materials":
			return echo.NewHTTPError(http.StatusConflict, "Stock de materiales insuficiente o material archivado")
		case "invalid_order_product":
			return echo.NewHTTPError(http.StatusConflict, "El pedido contiene un producto o variante que ya no existe")
		}
	}
	return storageError(c, err)
}

type materialUsage struct {
	MaterialID string `json:"material_id"`
	Quantity   string `json:"quantity"`
}

var materialQuantity = regexp.MustCompile(`^[0-9]{1,10}(\.[0-9]{1,6})?$`)

func validMaterials(lines []materialUsage) bool {
	if len(lines) > 100 {
		return false
	}
	for _, line := range lines {
		var id pgtype.UUID
		if id.Scan(line.MaterialID) != nil || !id.Valid || !materialQuantity.MatchString(line.Quantity) ||
			strings.Trim(line.Quantity, "0.") == "" {
			return false
		}
	}
	return true
}
