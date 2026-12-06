# API Go de Neon Nova

Esta carpeta es el destino de la migración. La API previa está en [`apps/api_old/`](../api_old/). Para planificar o ejecutar una fase, consultá [la skill de migración](../../skills/migration-to-go/SKILL.md).

## Arquitectura

- Usá Go, Echo, PostgreSQL, `sqlc` con `pgx/v5` y un `pgxpool` por proceso.
- Organizá el monolito por funcionalidad. Componé dependencias explícitamente, mantené Echo en el borde HTTP y dejá reglas, consultas y transacciones cerca del módulo que las usa. Creá interfaces pequeñas cuando haya una necesidad concreta de probar o sustituir una dependencia.
- Devolvé errores de handlers y middleware a `e.HTTPErrorHandler`. Conservá los estados HTTP y formatos pactados. Usá mensajes genéricos para fallas internas y registrá la causa con el identificador de solicitud.
- Arrancá con una réplica stateless. Configurá `DB_MAX_CONNS` según el presupuesto efectivo de PostgreSQL, contando otros consumidores y el solapamiento de despliegues. Sumá réplicas cuando las métricas de la API, la base y el costo justifiquen el cambio.

## Cómo migrar una funcionalidad

1. Rastreá el recorrido desde la web y revisá controladores, servicios, DTOs, guards y Prisma en la API anterior. Incluí las llamadas directas a Supabase y las políticas o funciones SQL que hoy aplican reglas a ese recorrido.
2. Aplicá el [acuerdo de contratos de la raíz](../../AGENTS.md#contratos-y-decisiones). Para una operación HTTP, fijá método y ruta, formatos, estados, permisos y efectos de escritura. Si es una operación que admite reintentos, definí qué ocurre al repetirla. Probá el contrato con sus consumidores.
3. Contrastá el esquema real con los historiales de Prisma y Supabase. Establecé un baseline y una sola vía de aplicación de migraciones al destino antes de modificar datos. Escribí y revisá SQL, y regenerá el código de `sqlc` desde sus fuentes.
4. Cuando exista el módulo Go, ejecutá `go test ./...` desde esta carpeta y probá contra PostgreSQL aislado si cambia persistencia. Verificá éxito, errores y accesos denegados en el recorrido afectado. Para el piloto, compará con NestJS bajo la misma carga y registrá latencia, errores, recursos, pool y costo.

## Pruebas

- Escribí pruebas selectivas para contratos, permisos, reglas de negocio críticas y regresiones concretas. Elegí los casos cuyo fallo tendría una consecuencia clara para un consumidor o para los datos.
- Cuando una funcionalidad nueva necesite una prueba, escribila antes de implementar el comportamiento. Confirmá que falla por el motivo esperado, implementá el cambio mínimo y comprobá que pasa.
- Probá como caja negra desde la interfaz que usa el consumidor. Para HTTP, enviá la solicitud al router real y verificá la respuesta y, cuando corresponda, los efectos observables sobre los datos.
