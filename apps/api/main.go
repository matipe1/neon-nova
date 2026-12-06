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

	"github.com/matipe1/neon-nova/apps/api/internal/auth"
	authdb "github.com/matipe1/neon-nova/apps/api/internal/auth/db"
	"github.com/matipe1/neon-nova/apps/api/internal/catalog"
	"github.com/matipe1/neon-nova/apps/api/internal/catalog/db"
	"github.com/matipe1/neon-nova/apps/api/internal/checkout"
	checkoutdb "github.com/matipe1/neon-nova/apps/api/internal/checkout/db"
	"github.com/matipe1/neon-nova/apps/api/internal/customers"
	customersdb "github.com/matipe1/neon-nova/apps/api/internal/customers/db"
	"github.com/matipe1/neon-nova/apps/api/internal/finance"
	financedb "github.com/matipe1/neon-nova/apps/api/internal/finance/db"
	"github.com/matipe1/neon-nova/apps/api/internal/inventory"
	inventorydb "github.com/matipe1/neon-nova/apps/api/internal/inventory/db"
	"github.com/matipe1/neon-nova/apps/api/internal/orders"
	ordersdb "github.com/matipe1/neon-nova/apps/api/internal/orders/db"
)

func main() {
	e := echo.New()
	e.Use(middleware.RequestID())
	e.Use(middleware.RequestLoggerWithConfig(middleware.RequestLoggerConfig{
		LogMethod: true, LogURIPath: true, LogStatus: true, LogLatency: true, LogRequestID: true,
		HandleError: true,
		LogValuesFunc: func(c *echo.Context, v middleware.RequestLoggerValues) error {
			c.Logger().Info("REQUEST", "method", v.Method, "uri", v.URIPath,
				"status", v.Status, "latency", v.Latency, "request_id", v.RequestID)
			return nil
		},
	}))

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

		if clientID := os.Getenv("PANEL_GOOGLE_CLIENT_ID"); clientID != "" {
			clientSecret := os.Getenv("PANEL_GOOGLE_CLIENT_SECRET")
			webOrigin := os.Getenv("PANEL_WEB_ORIGIN")
			adminSubject := os.Getenv("PANEL_GOOGLE_ADMIN_SUB")
			queries := authdb.New(pool)

			if !auth.Register(e, clientID, clientSecret, webOrigin, adminSubject, queries) {
				log.Fatal("no se pudo configurar el login de Google")
			}

			registerOrders(e, pool, queries, adminSubject, webOrigin)
			registerAdminCatalog(e, pool, queries, adminSubject, webOrigin)
			registerCustomers(e, pool, queries, adminSubject, webOrigin)
			registerInventory(e, pool, queries, adminSubject, webOrigin)
			registerFinance(e, pool, queries, adminSubject, webOrigin)
		}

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

func registerOrders(e *echo.Echo, pool *pgxpool.Pool, sessions *authdb.Queries, adminSubject, webOrigin string) {
	queries := ordersdb.New(pool)
	grants := map[string]bool{"orders:read": true, "orders:write": true, "orders:payments:write": true}
	canRead := auth.RequirePermission(sessions, adminSubject, grants, "orders:read")
	e.GET("/api/admin/orders", orders.List(queries), canRead)
	e.GET("/api/admin/orders/:orderId", orders.Get(queries), canRead)
	canWrite := auth.RequirePermission(sessions, adminSubject, grants, "orders:write")
	e.POST("/api/admin/orders", orders.CreateManual(queries), canWrite, auth.RequireOrigin(webOrigin))
	e.PUT("/api/admin/orders/:orderId/budget", orders.UpdateBudget(queries), canWrite, auth.RequireOrigin(webOrigin))
	e.PATCH("/api/admin/orders/:orderId/status", orders.ChangeStatus(queries), canWrite, auth.RequireOrigin(webOrigin))
	canCollect := auth.RequirePermission(sessions, adminSubject, grants, "orders:payments:write")
	e.POST("/api/admin/orders/:orderId/payments", orders.RecordPayment(queries, false), canCollect, auth.RequireOrigin(webOrigin))
	e.POST("/api/admin/orders/:orderId/payments/:paymentId/refunds", orders.RecordPayment(queries, true), canCollect, auth.RequireOrigin(webOrigin))
}

func registerAdminCatalog(e *echo.Echo, pool *pgxpool.Pool, sessions *authdb.Queries, adminSubject, origin string) {
	queries := db.New(pool)
	grants := map[string]bool{"catalog:read": true, "catalog:write": true}
	read := auth.RequirePermission(sessions, adminSubject, grants, "catalog:read")
	write := auth.RequirePermission(sessions, adminSubject, grants, "catalog:write")
	originCheck := auth.RequireOrigin(origin)
	e.GET("/api/admin/catalog", catalog.ListAdmin(queries), read)
	e.PUT("/api/admin/catalog/products/:productId", catalog.SaveProduct(queries), write, originCheck)
	e.PUT("/api/admin/catalog/categories/:categoryId", catalog.SaveCategory(queries), write, originCheck)
	e.DELETE("/api/admin/catalog/categories/:categoryId", catalog.DeleteCategory(queries), write, originCheck)
}

func registerCustomers(e *echo.Echo, pool *pgxpool.Pool, sessions *authdb.Queries, adminSubject, origin string) {
	queries := customersdb.New(pool)
	grants := map[string]bool{"customers:read": true, "customers:write": true}
	read := auth.RequirePermission(sessions, adminSubject, grants, "customers:read")
	write := auth.RequirePermission(sessions, adminSubject, grants, "customers:write")
	checkOrigin := auth.RequireOrigin(origin)
	e.GET("/api/admin/customers", customers.List(queries), read)
	e.GET("/api/admin/customers/order-history", customers.History(queries), read)
	e.POST("/api/admin/customers", customers.Save(queries, true), write, checkOrigin)
	e.PUT("/api/admin/customers/:customerId", customers.Save(queries, false), write, checkOrigin)
	e.PATCH("/api/admin/customers/:customerId/archive", customers.Archive(queries), write, checkOrigin)
}

func registerInventory(e *echo.Echo, pool *pgxpool.Pool, sessions *authdb.Queries, adminSubject, origin string) {
	queries := inventorydb.New(pool)
	grants := map[string]bool{"inventory:read": true, "inventory:write": true}
	read := auth.RequirePermission(sessions, adminSubject, grants, "inventory:read")
	write := auth.RequirePermission(sessions, adminSubject, grants, "inventory:write")
	checkOrigin := auth.RequireOrigin(origin)
	e.GET("/api/admin/inventory/:kind", inventory.List(queries), read)
	e.PUT("/api/admin/inventory/:kind/:materialId", inventory.Save(queries), write, checkOrigin)
	e.PATCH("/api/admin/inventory/:kind/:materialId/stock", inventory.Adjust(queries), write, checkOrigin)
	e.DELETE("/api/admin/inventory/:kind/:materialId", inventory.Archive(queries), write, checkOrigin)
}

func registerFinance(e *echo.Echo, pool *pgxpool.Pool, sessions *authdb.Queries, adminSubject, origin string) {
	queries := financedb.New(pool)
	grants := map[string]bool{"finance:read": true, "finance:write": true}
	read := auth.RequirePermission(sessions, adminSubject, grants, "finance:read")
	write := auth.RequirePermission(sessions, adminSubject, grants, "finance:write")
	checkOrigin := auth.RequireOrigin(origin)
	e.GET("/api/admin/finance/categories", finance.Read(queries.ListCategories), read)
	e.GET("/api/admin/finance/transactions", finance.Read(queries.ListTransactions), read)
	e.POST("/api/admin/finance/transactions", finance.Create(queries), write, checkOrigin)
	e.DELETE("/api/admin/finance/transactions/:transactionId", finance.Void(queries), write, checkOrigin)
}
