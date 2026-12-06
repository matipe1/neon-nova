package orders

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/orders/db"
)

type summary struct {
	ID            string    `json:"id"`
	Reference     string    `json:"reference"`
	Source        string    `json:"source"`
	Status        string    `json:"status"`
	CustomerName  string    `json:"customer_name"`
	CustomerPhone string    `json:"customer_phone"`
	CreatedAt     time.Time `json:"created_at"`
	TotalPrice    string    `json:"total_price"`
	IsPaid        bool      `json:"is_paid"`
	ItemsSummary  string    `json:"items_summary,omitempty"`
}

type item struct {
	Position      int32       `json:"position"`
	ProductID     pgtype.Text `json:"product_id"`
	VariantID     pgtype.Text `json:"variant_id"`
	Name          string      `json:"item_name"`
	Quantity      int32       `json:"quantity"`
	UnitSalePrice string      `json:"unit_sale_price"`
	Notes         pgtype.Text `json:"notes"`
}

type cursor struct {
	Date   time.Time
	ID     string
	Status string
}

func List(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		status := c.QueryParam("status")
		switch status {
		case "", "UNCONFIRMED", "BUDGETED", "CONFIRMED", "COMPLETED", "REJECTED", "CANCELLED":
		default:
			return echo.NewHTTPError(http.StatusBadRequest, "Estado inválido")
		}
		limit := 25
		if raw := c.QueryParam("limit"); raw != "" {
			var err error
			limit, err = strconv.Atoi(raw)
			if err != nil || limit < 1 || limit > 100 {
				return echo.NewHTTPError(http.StatusBadRequest, "Límite inválido")
			}
		}

		params := db.ListOrdersParams{
			Status:   pgtype.Text{String: status, Valid: status != ""},
			PageSize: int32(limit + 1),
		}
		if raw := c.QueryParam("cursor"); raw != "" {
			var position cursor
			decoded, err := base64.RawURLEncoding.DecodeString(raw)
			if err != nil || json.Unmarshal(decoded, &position) != nil ||
				position.Status != status || position.Date.IsZero() ||
				params.BeforeID.Scan(position.ID) != nil || !params.BeforeID.Valid {
				return echo.NewHTTPError(http.StatusBadRequest, "Cursor inválido")
			}
			params.BeforeDate = pgtype.Timestamptz{Time: position.Date, Valid: true}
		}
		rows, err := queries.ListOrders(c.Request().Context(), params)
		if err != nil {
			return storageError(c, err)
		}

		result := struct {
			Orders     []summary `json:"orders"`
			NextCursor *string   `json:"next_cursor"`
		}{Orders: make([]summary, 0, min(len(rows), limit))}
		for _, row := range rows[:min(len(rows), limit)] {
			result.Orders = append(result.Orders, summary{
				ID: row.ID, Reference: row.Reference, Source: row.Source, Status: row.Status,
				CustomerName: row.SubmittedName, CustomerPhone: row.SubmittedPhone,
				CreatedAt: row.CreatedAt.Time, TotalPrice: row.TotalPrice, IsPaid: row.IsPaid,
				ItemsSummary: row.ItemsSummary,
			})
		}
		if len(rows) > limit {
			last := rows[limit-1]
			raw, err := json.Marshal(cursor{Date: last.CreatedAt.Time, ID: last.ID, Status: status})
			if err != nil {
				return storageError(c, err)
			}
			encoded := base64.RawURLEncoding.EncodeToString(raw)
			result.NextCursor = &encoded
		}
		return c.JSON(http.StatusOK, result)
	}
}

func Get(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var id pgtype.UUID
		if err := id.Scan(strings.TrimSpace(c.Param("orderId"))); err != nil || !id.Valid {
			return echo.NewHTTPError(http.StatusBadRequest, "Identificador de pedido inválido")
		}
		ctx := c.Request().Context()
		row, err := queries.GetOrder(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return echo.NewHTTPError(http.StatusNotFound, "Pedido no encontrado")
		}
		if err != nil {
			return storageError(c, err)
		}
		lines, err := queries.ListOrderItems(ctx, id)
		if err != nil {
			return storageError(c, err)
		}
		items := make([]item, 0, len(lines))
		for _, line := range lines {
			items = append(items, item{
				Position: line.Position, ProductID: line.ProductID, VariantID: line.VariantID,
				Name: line.ItemName, Quantity: line.Quantity, UnitSalePrice: line.UnitSalePrice, Notes: line.Notes,
			})
		}
		return c.JSON(http.StatusOK, struct {
			summary
			Balance            string          `json:"balance"`
			Payments           json.RawMessage `json:"payments"`
			Version            int32           `json:"version"`
			InternalNotes      pgtype.Text     `json:"internal_notes"`
			OriginalWebTotal   string          `json:"original_web_total,omitempty"`
			QuotedTotal        string          `json:"quoted_total,omitempty"`
			AgreedTotal        string          `json:"agreed_total,omitempty"`
			UpdatedAt          time.Time       `json:"updated_at"`
			CustomerNotes      pgtype.Text     `json:"customer_notes"`
			DeliveryPreference pgtype.Text     `json:"delivery_preference"`
			PaymentPreference  pgtype.Text     `json:"payment_preference"`
			Items              []item          `json:"items"`
		}{
			summary: summary{
				ID: row.ID, Reference: row.Reference, Source: row.Source, Status: row.Status,
				CustomerName: row.SubmittedName, CustomerPhone: row.SubmittedPhone,
				CreatedAt: row.CreatedAt.Time, TotalPrice: row.TotalPrice, IsPaid: row.IsPaid,
			},
			Balance: row.Balance, Payments: json.RawMessage(row.Payments), Version: row.Version, InternalNotes: row.InternalNotes, OriginalWebTotal: row.OriginalWebTotal,
			QuotedTotal: row.QuotedTotal, AgreedTotal: row.AgreedTotal, UpdatedAt: row.UpdatedAt.Time, CustomerNotes: row.CustomerNotes,
			DeliveryPreference: row.DeliveryPreference, PaymentPreference: row.PaymentPreference, Items: items,
		})
	}
}

func storageError(c *echo.Context, err error) error {
	c.Logger().Error("no se pudo consultar pedidos",
		"request_id", c.Response().Header().Get(echo.HeaderXRequestID), "error", err)
	return echo.NewHTTPError(http.StatusInternalServerError, "No se pudieron consultar los pedidos")
}
