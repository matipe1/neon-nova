package catalog

import (
	"net/http"

	"github.com/labstack/echo/v5"

	"github.com/matipe1/neon-nova/apps/api/internal/catalog/db"
)

type category struct {
	ID        string  `json:"id"`
	Name      string  `json:"name"`
	Image     *string `json:"image"`
	Published bool    `json:"published"`
}

type variant struct {
	ID    string  `json:"id"`
	Name  string  `json:"name"`
	Price float64 `json:"price"`
}

type product struct {
	ID          string    `json:"id"`
	Slug        string    `json:"slug"`
	CategoryID  string    `json:"category_id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Images      []string  `json:"images"`
	SalePrice   float64   `json:"sale_price"`
	Available   bool      `json:"available"`
	Variants    []variant `json:"variants"`
}

type catalogResponse struct {
	Categories []category `json:"categories"`
	Products   []product  `json:"products"`
}

func List(c *echo.Context) error {
	catalog := catalogResponse{
		Categories: []category{
			{ID: "hogar", Name: "Hogar", Published: true},
		},
		Products: []product{
			{
				ID:          "lampara-led",
				Slug:        "lampara-led",
				CategoryID:  "hogar",
				Name:        "Lámpara LED",
				Description: "Lámpara impresa en 3D.",
				Images:      []string{},
				SalePrice:   9800.50,
				Available:   true,
				Variants: []variant{
					{ID: "luz-calida", Name: "Luz cálida", Price: 10500.50},
				},
			},
		},
	}

	return c.JSON(http.StatusOK, catalog)
}

func ListFromDB(queries *db.Queries) echo.HandlerFunc {
	return func(c *echo.Context) error {
		body, err := queries.GetPublicCatalog(c.Request().Context())
		if err != nil {
			return err
		}

		return c.JSONBlob(http.StatusOK, body)
	}
}
