package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"

	"github.com/matipe1/neon-nova/apps/api/internal/catalog"
)

func main() {
	e := echo.New()
	e.Use(middleware.RequestLogger())

	e.GET("/healthz", func(c *echo.Context) error {
		return c.JSON(http.StatusOK, map[string]string{"status": "ok"})
	})

	e.GET("/api/catalog", catalog.List)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	server := echo.StartConfig{
		Address:         ":" + port,
		GracefulTimeout: 5 * time.Second,
	}

	if err := server.Start(ctx, e); err != nil {
		log.Fatal(err)
	}
}
