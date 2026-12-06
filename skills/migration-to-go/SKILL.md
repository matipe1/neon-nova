---
name: migration-to-go
description: Guía la migración progresiva de Neon Nova desde NestJS, Prisma y Supabase hacia Go con Echo, sqlc y pgxpool en Railway. Usar para auditar la migración, preparar o implementar el piloto, trasladar datos y accesos de Supabase, comparar costos o decidir el corte y el escalado.
---

# Migrar Neon Nova a Go y Railway

Avanzá por cambios chicos y comprobables. Empezá por la fase que pidió el usuario y revisá en el repositorio qué ya se hizo. Explicá al comienzo qué recorrido vas a revisar o cambiar, por qué y con qué prueba vas a verificarlo. Si el pedido es de diagnóstico, entregá hallazgos y decisiones con evidencia del repositorio.

## Decisiones de implementación

- Usá Echo, SQL escrito y revisado con `sqlc` y `pgx/v5`, con un `pgxpool` por proceso. Aplicá el principio «menos es más» con un monolito modular por funcionalidad, composición explícita e interfaces pequeñas donde exista una necesidad concreta.
- Mantené Echo en el borde HTTP. Devolvé errores al `e.HTTPErrorHandler` y preservá el contrato público y los permisos. Los errores internos quedan en logs con identificador de solicitud.
- Empezá con una réplica stateless. Validá el límite del pool por entorno contra la capacidad efectiva de PostgreSQL y los procesos simultáneos, incluido el solapamiento de despliegues. Evaluá más réplicas según latencia, errores, recursos, espera del pool y costo.

## Trabajar con el repositorio actual

- Usá los [ADR](../../context/adr/README.md) para saber qué decisiones ya se tomaron. Consultá las [reglas de pedidos](../../docs/order-workflow.md) cuando el cambio afecte estados, stock o cobros.
- Leé las instrucciones de la [API](../../apps/api/AGENTS.md) y la [web](../../apps/web/AGENTS.md). Para levantar el piloto y verificarlo, usá la [guía de la API](../../apps/api/README.md).
- Cuando el usuario esté aprendiendo Go, explicá el recorrido con un archivo real y una comprobación reproducible. Si el trabajo es guiado, proponé un cambio por vez y terminá indicando el siguiente paso.

## Fases y evidencia para avanzar

1. **Inventario.** Revisá la API anterior en `apps/api_old/`, la web en `apps/web/` y el SQL de `supabase/migrations/`. El destino de Go es `apps/api/`. Rastreá rutas NestJS, Prisma y llamadas directas a Supabase. Registrá contratos, permisos, datos y dependencias confirmadas. Identificá qué falta comprobar en producción.
2. **Referencia y datos.** Caracterizá el comportamiento actual. Reconciliá los historiales SQL, acordá quién aplica las migraciones y probá la restauración en un entorno aislado. Verificá datos, permisos, autenticación, RPC y archivos según el inventario.
3. **Piloto.** Implementá un recorrido completo y acotado en Go. Probá lectura, escritura, validación y acceso denegado según el contrato. Compará con el recorrido vigente en condiciones equivalentes y registrá latencia, errores, RAM, CPU, pool y costo.
4. **Migración y corte.** Continuá por funcionalidad cuando el piloto demuestre paridad y justifique el cambio. Antes de un corte autorizado, verificá el backup restaurable, el plan de reversión y cómo reconciliar escrituras. Incluí pruebas desde el frontend hasta PostgreSQL.
5. **Operación y reutilización.** Ajustá el pool o las réplicas según mediciones. Prepará un GitHub Template cuando se estabilice el arranque de proyecto. Extraé un módulo Go versionado cuando el mismo código tenga consumidores reales y una interfaz estable.

Al terminar cada fase, resumí qué cambió, por qué, qué prueba lo demuestra y cuál es el siguiente paso. Explicá el recorrido con un ejemplo del proyecto. Marcá las hipótesis y las pruebas pendientes. Vinculá los archivos relevantes para que el usuario pueda seguirlas.

Consultá el [plan de migración](references/neon-nova-plan-migracion-go-railway.md) por sección. Usá la 3 para arquitectura, errores y pool, la 4 y la 5 para fases y Supabase, y la 6 a la 8 para costos, benchmark y criterios de avance.
