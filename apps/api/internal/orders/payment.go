package orders

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/orders/db"
)

func RecordPayment(queries *db.Queries, refund bool) echo.HandlerFunc {
	return func(c *echo.Context) error {
		var orderID, requestID, paymentID pgtype.UUID
		var input struct {
			RequestID  string    `json:"request_id"`
			Amount     string    `json:"amount"`
			Method     string    `json:"method,omitempty"`
			OccurredAt time.Time `json:"occurred_at"`
			Notes      string    `json:"notes,omitempty"`
		}
		if !decode(c, &input) || orderID.Scan(c.Param("orderId")) != nil || !orderID.Valid ||
			requestID.Scan(input.RequestID) != nil || !requestID.Valid ||
			!pricePattern.MatchString(input.Amount) || strings.Trim(input.Amount, "0.") == "" ||
			input.OccurredAt.IsZero() || input.OccurredAt.After(time.Now()) || len(input.Notes) > 1000 {
			return echo.NewHTTPError(http.StatusBadRequest, "Movimiento de cobro inválido")
		}
		if refund {
			if paymentID.Scan(c.Param("paymentId")) != nil || !paymentID.Valid || input.Method != "" {
				return echo.NewHTTPError(http.StatusBadRequest, "Devolución inválida")
			}
		} else {
			switch input.Method {
			case "CASH", "TRANSFER", "CARD", "OTHER":
			default:
				return echo.NewHTTPError(http.StatusBadRequest, "Medio de pago inválido")
			}
		}
		payload, err := json.Marshal(input)
		if err != nil {
			return storageError(c, err)
		}
		data, err := queries.RecordOrderPayment(c.Request().Context(), db.RecordOrderPaymentParams{
			OrderID: orderID, RefundOf: paymentID, Payload: payload,
		})
		if err != nil {
			return storageError(c, err)
		}
		var result struct {
			ID      string `json:"id"`
			Balance string `json:"balance"`
			Code    string `json:"code,omitempty"`
			Created bool   `json:"created"`
		}
		if err := json.Unmarshal(data, &result); err != nil {
			return storageError(c, err)
		}
		switch result.Code {
		case "not_found":
			return echo.NewHTTPError(http.StatusNotFound, "Pedido o cobro no encontrado")
		case "not_confirmed":
			return echo.NewHTTPError(http.StatusConflict, "Confirmá el pedido para registrar un pago")
		case "over_balance":
			return echo.NewHTTPError(http.StatusConflict, "El cobro supera el saldo pendiente")
		case "over_refund":
			return echo.NewHTTPError(http.StatusConflict, "La devolución supera el importe disponible")
		case "conflict":
			return echo.NewHTTPError(http.StatusConflict, "El identificador ya corresponde a otro movimiento")
		}
		status := http.StatusOK
		if result.Created {
			status = http.StatusCreated
		}
		return c.JSON(status, result)
	}
}
