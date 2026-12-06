# API Go de Neon Nova

Monolito modular con Echo, PostgreSQL, `sqlc` y `pgxpool`. El módulo y la versión de Go se declaran en [go.mod](go.mod).

## Arranque rápido

Desde `apps/api`:

```bash
go version
go run .
```

En otra terminal, probá `curl -i http://127.0.0.1:8080/healthz` y `curl -i http://127.0.0.1:8080/api/catalog`. Sin `DATABASE_URL`, la API sirve el catálogo de ejemplo. `PORT` permite cambiar el puerto.

## PostgreSQL y checkout de prueba

1. Prepará una base PostgreSQL vacía y aislada. Desde `apps/api`, configurá `GOOSE_DRIVER=postgres` y `GOOSE_DBSTRING` con la conexión a esa base. Ejecutá `goose -dir migrations up` y confirmá las versiones con `goose -dir migrations status`.
2. Cargá el catálogo ficticio con `psql "$GOOSE_DBSTRING" -v ON_ERROR_STOP=1 -f internal/catalog/testdata/seed.sql`.
3. Arrancá Go con `DATABASE_URL` apuntando a esa misma base y `CHECKOUT_WEB_ORIGIN` con el origen exacto de la web de prueba, por ejemplo `http://localhost:5173`. En Railway usá una referencia al PostgreSQL privado del entorno. `POST /api/checkout` se registra cuando ambas variables están configuradas.
4. Para probar por HTTP, configurá `CHECKOUT_TEST_URL` con la URL de la API y `CHECKOUT_TEST_DATABASE_URL` con la conexión a esa misma base aislada. Ejecutá `go test -run '^TestCheckoutContract$' -count=1 -v`. La prueba escribe pedidos ficticios.

## Cómo leer una funcionalidad

Para seguir un ejemplo real, buscá el registro de `/api/checkout` en [main.go](main.go). [El handler](internal/checkout/handler.go) valida el cuerpo y llama al método generado por `sqlc`. [La consulta](internal/checkout/queries.sql) llama a la función PostgreSQL definida en [la migración](migrations/0002_checkout.sql). Esa función guarda el pedido y sus ítems de forma atómica. [La prueba de contrato](checkout_test.go) verifica el resultado desde HTTP y comprueba los efectos en la base.

Cuando cambie SQL, ejecutá `goose -dir migrations validate`, `sqlc generate` y `go test ./...`. Para criterios de implementación, seguí [AGENTS.md](AGENTS.md).

## Panel sobre Railway

Para registrar las rutas de autenticación y administración, configurá `DATABASE_URL`, `PANEL_GOOGLE_CLIENT_ID`, `PANEL_GOOGLE_CLIENT_SECRET`, `PANEL_GOOGLE_ADMIN_SUB` y `PANEL_WEB_ORIGIN`. Registrá en Google `PANEL_WEB_ORIGIN` más `/api/auth/google/callback`. Para checkout, configurá también `CHECKOUT_WEB_ORIGIN` con ese mismo origen. Las credenciales pertenecen al servicio Go de cada entorno.

Aplicá Goose antes de activar el código nuevo. La versión de PostgreSQL del piloto es 18. La [prueba de PostgreSQL](orders_postgres_test.go) requiere una base local desechable y migrada. Usa datos ficticios y prueba el router HTTP sin hablar con Google:

```bash
ORDERS_TEST_DATABASE_URL='host=/ruta/al/socket dbname=neon_nova_test' go test ./... -count=1
```

Con el servicio desplegado, `PANEL_TEST_URL` habilita las comprobaciones HTTP anónimas y el inicio del flujo con Google. La aceptación con una cuenta real se hace desde la web del mismo entorno.

## Contratos del panel

Las rutas administrativas exigen sesión y permiso en Go. Las escrituras también verifican el origen. Una sesión ausente o vencida devuelve `401`, un permiso u origen denegado devuelve `403` y los conflictos de estado, stock o versión devuelven `409`.

| Funcionalidad | Rutas |
| --- | --- |
| Pedidos | `GET /api/admin/orders` con `status`, `limit` y `cursor` opcionales. `GET /api/admin/orders/:orderId` para el detalle. `POST /api/admin/orders` crea un pedido manual con `request_id`; `PUT /api/admin/orders/:orderId/budget` guarda la cotización; `PATCH /api/admin/orders/:orderId/status` aplica la transición. Presupuestos y cambios de estado requieren la versión actual. |
| Cobros | `POST /api/admin/orders/:orderId/payments` y `POST /api/admin/orders/:orderId/payments/:paymentId/refunds`. Ambas aceptan una referencia de solicitud para reintentos. Los importes del contrato de pedidos y cobros se expresan como decimales en texto. |
| Catálogo | `GET /api/admin/catalog`, `PUT /api/admin/catalog/products/:productId`, `PUT /api/admin/catalog/categories/:categoryId` y `DELETE /api/admin/catalog/categories/:categoryId`. El catálogo público vive en `GET /api/catalog`. |
| Clientes | `GET /api/admin/customers`, `GET /api/admin/customers/order-history`, `POST /api/admin/customers`, `PUT /api/admin/customers/:customerId` y `PATCH /api/admin/customers/:customerId/archive`. |
| Materiales | `GET /api/admin/inventory/:kind`, `PUT` y `DELETE /api/admin/inventory/:kind/:materialId`, y `PATCH /api/admin/inventory/:kind/:materialId/stock`. `kind` acepta `filaments` o `supplies`. Al finalizar un pedido se informa `materials` con los materiales y cantidades consumidos, o una lista vacía si no hubo consumo. |
| Finanzas | `GET /api/admin/finance/categories`, `GET` y `POST /api/admin/finance/transactions` y `DELETE /api/admin/finance/transactions/:transactionId`. Los cobros y devoluciones aparecen desde el registro del pedido. Solo los movimientos manuales se pueden anular en Finanzas. |
