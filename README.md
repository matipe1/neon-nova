# Neon Nova

Catálogo público y panel de gestión para un taller de impresión 3D y cartelería LED.

## Arranque local

- **Web demo.** Instalá dependencias con `pnpm --dir apps/web install` y ejecutá `pnpm --dir apps/web dev:demo`. Abrí [el catálogo de prueba](http://127.0.0.1:4179/catalogo). Los pedidos de la demo se guardan en el navegador y se pueden consultar en `/orders`.
- **API Go.** Entrá en `apps/api` y ejecutá `go run .`. La [guía de la API](apps/api/README.md) explica cómo probar PostgreSQL, Goose y el checkout.
- **Integración web.** La [guía de la web](apps/web/README.md) indica cómo conectar una web de prueba con la API Go.

## Estado de la migración

Go y PostgreSQL en Railway implementan el catálogo y el checkout del piloto. El panel actual y los recorridos públicos sin configuración de Go siguen usando Supabase. El destino es retirar Supabase después de migrar los recorridos y verificar el corte, incluido el [nuevo acceso al panel con Google](context/adr/0002-identidad-del-panel.md).

## Documentación

- [Cómo trabajar en el repo](AGENTS.md) y [diseño de la web](apps/web/DESIGN.md).
- [Reglas de pedidos acordadas](docs/order-workflow.md) y [requisitos originales](docs/requirements-spec.md).
- [Decisiones de arquitectura](context/adr/README.md) y [guía de migración](skills/migration-to-go/SKILL.md).
