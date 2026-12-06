package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"

	"github.com/matipe1/neon-nova/apps/api/internal/catalog"
	"github.com/matipe1/neon-nova/apps/api/internal/catalog/db"
	"github.com/matipe1/neon-nova/apps/api/internal/checkout"
	checkoutdb "github.com/matipe1/neon-nova/apps/api/internal/checkout/db"
)

func main() {
	e := echo.New()
	e.Use(middleware.RequestID())
	e.Use(middleware.RequestLogger())

	e.GET("/healthz", func(c *echo.Context) error {
		return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
	})

	catalogHandler := catalog.List

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if databaseURL := os.Getenv("DATABASE_URL"); databaseURL != "" {
		dbCtx, cancel := context.WithTimeout(ctx, 5*time.Second)

		pool, err := pgxpool.New(dbCtx, databaseURL)
		if err != nil {
			cancel()
			log.Fatal("configuración de PostgreSQL inválida")
		}
		defer pool.Close()

		err = pool.Ping(dbCtx)
		cancel()
		if err != nil {
			log.Fatal("no se pudo conectar a PostgreSQL")
		}

		log.Print("PostgreSQL conectado")
		catalogHandler = catalog.ListFromDB(db.New(pool))

		if origin := os.Getenv("CHECKOUT_WEB_ORIGIN"); origin != "" {
			e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
				AllowOrigins: []string{origin},
				AllowMethods: []string{http.MethodGet, http.MethodPost},
				AllowHeaders: []string{echo.HeaderContentType},
			}))
			e.POST("/api/checkout", checkout.Create(checkoutdb.New(pool)))
		}
	}

	e.GET("/api/catalog", catalogHandler)

	server := echo.StartConfig{
		Address:         ":" + port,
		GracefulTimeout: 5 * time.Second,
	}

	if err := server.Start(ctx, e); err != nil {
		log.Fatal(err)
	}
}
