# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Checkout Go en preproducción

En una base de prueba vacía, ejecutá `goose -dir migrations up` desde `apps/api` con `GOOSE_DRIVER=postgres` y `GOOSE_DBSTRING` apuntando a esa base. Verificá ambas versiones con `goose -dir migrations status` y después cargá `internal/catalog/testdata/seed.sql`. Configurá `DATABASE_URL` en el servicio Go con la referencia al PostgreSQL de ese entorno y `CHECKOUT_WEB_ORIGIN` con el origen exacto de la web de prueba, por ejemplo `https://preview.example.com`, sin ruta ni barra final. La ruta de escritura se registra cuando ambas variables están configuradas.

Configurá `VITE_STOREFRONT_API_URL` en la web de prueba con la URL base de la API Go. El catálogo y el checkout usan esa URL. Para repetir la prueba de contrato, usá un catálogo ficticio y ejecutá `go test -run '^TestCheckoutContract$' -count=1 -v` desde `apps/api` con `CHECKOUT_TEST_URL` y `CHECKOUT_TEST_DATABASE_URL` apuntando al mismo entorno aislado. La prueba escribe pedidos ficticios.

Para habilitar el recorrido en producción, primero verificá que el panel pueda leer y gestionar los pedidos de Go. El [contrato del checkout](../../context/adr/0001-contrato-checkout-publico.md) fija la respuesta que espera la web.
