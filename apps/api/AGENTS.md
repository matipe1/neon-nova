# API Go de Neon Nova

Esta carpeta contiene la API Go. Consultá el [arranque local](README.md) para reproducir los recorridos. La API previa está en [`apps/api_old/`](../api_old/). Para planificar o ejecutar una fase, consultá [la skill de migración](../../skills/migration-to-go/SKILL.md).

## Arquitectura

- Usá Go, Echo, PostgreSQL, `sqlc` con `pgx/v5` y un `pgxpool` por proceso.
- Organizá el monolito por funcionalidad. Componé dependencias explícitamente, mantené Echo en el borde HTTP y dejá reglas, consultas y transacciones cerca del módulo que las usa. Creá interfaces pequeñas cuando haya una necesidad concreta de probar o sustituir una dependencia.
- Devolvé errores de handlers y middleware a `e.HTTPErrorHandler`. Conservá los estados HTTP y formatos pactados. Usá mensajes genéricos para fallas internas y registrá la causa con el identificador de solicitud.
- Arrancá con una réplica stateless. Dimensioná el límite del pool según el presupuesto efectivo de PostgreSQL, contando otros consumidores y el solapamiento de despliegues. Sumá réplicas cuando las métricas de la API, la base y el costo justifiquen el cambio.
- Para el panel, seguí el [ADR de identidad y acceso](../../context/adr/0002-identidad-del-panel.md). Reutilizá la comprobación de sesión, exigí el permiso de cada ruta en Go y comprobá el origen en operaciones autenticadas que escriban datos.

## Cómo migrar una funcionalidad

1. Rastreá el recorrido desde la web y revisá controladores, servicios, DTOs, guards y Prisma en la API anterior. Incluí las llamadas directas a Supabase y las políticas o funciones SQL que hoy aplican reglas a ese recorrido.
2. Aplicá el [acuerdo de contratos de la raíz](../../AGENTS.md#contratos-y-decisiones). Para una operación HTTP, fijá método y ruta, formatos, estados, permisos y efectos de escritura. Si es una operación que admite reintentos, definí qué ocurre al repetirla. Probá el contrato con sus consumidores.
3. Contrastá el esquema real con los historiales de Prisma y Supabase. Si el cambio requiere DDL, aplicá la organización SQL de abajo y verificá el esquema de destino antes de migrar datos.
4. Ejecutá `go test ./...` desde esta carpeta y probá contra PostgreSQL aislado si cambia persistencia. Verificá éxito, errores y accesos denegados en el recorrido afectado. Cuando midas rendimiento, compará con el recorrido que hoy atiende al consumidor usando datos y operaciones equivalentes.

## Organización SQL

- `migrations/` es el historial común de Railway. Goose aplica las migraciones y registra las versiones. Una migración aplicada en un entorno compartido queda fija. Agrupá cambios que deban aplicarse juntos en la misma versión.
- Escribí las consultas en `internal/<funcionalidad>/queries.sql`. Dividí el archivo por operación cuando facilite la lectura. `sqlc.yaml` toma el esquema de `migrations/` y deja el código generado en `internal/<funcionalidad>/db/`. Regeneralo con `sqlc generate`.
- Conservá los datos ficticios en `testdata/` y cargalos explícitamente en una base de prueba.

## Pruebas

- Escribí pruebas selectivas para contratos, permisos, reglas de negocio críticas y regresiones concretas. Elegí los casos cuyo fallo tendría una consecuencia clara para un consumidor o para los datos.
- Cuando una funcionalidad nueva necesite una prueba, escribila antes de implementar el comportamiento. Confirmá que falla por el motivo esperado, implementá el cambio mínimo y comprobá que pasa.
- Probá como caja negra desde la interfaz que usa el consumidor. Para HTTP, enviá la solicitud al router real y verificá la respuesta y, cuando corresponda, los efectos observables sobre los datos.

## Referencias de trabajo

Consultá [golang-patterns](../../skills/golang-patterns/SKILL.md) para dudas de Go idiomático. La guía se conserva como referencia de [ECC](https://github.com/affaan-m/ECC/blob/main/skills/golang-patterns/SKILL.md) con su licencia MIT. Aplicá primero las convenciones de esta API y evaluá los ejemplos en el contexto de Echo, sqlc y pgx antes de reutilizarlos.

Si se pide explorar relaciones con Graphify, usá la [guía local](../../skills/graphify-local/SKILL.md).

Consultá [golang-database](../../skills/golang-database/SKILL.md) al revisar consultas, transacciones o el uso del pool de PostgreSQL. Para revisar los límites entre módulos, podés usar la guía global `codebase-design` si está disponible.
