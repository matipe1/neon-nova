# Neon Nova — Evaluación y plan de migración a Go y Railway

**Fecha:** 5 de diciembre de 2026
**Proyecto de referencia:** `/Users/matipe/Projects/Personal projects/neon-nova`
**Estado:** plan técnico y económico preliminar con una revisión inicial del repositorio. Pendientes el inventario de producción y las mediciones.

> Documento de evaluación. Los escenarios económicos son ilustrativos y las tarifas deben verificarse antes de decidir. Los [ADR](../../../context/adr/README.md) y la [guía de la API](../../../apps/api/README.md) reflejan las decisiones vigentes y el arranque actual.

## 1. Resumen ejecutivo

El objetivo es consolidar el alojamiento de los proyectos en Railway, mantener los servicios disponibles 24/7 y reducir el costo operativo por cliente para ofrecer una cuota mensual de USD 20 con un margen sostenible.

Se evalúan dos decisiones independientes:

- Migrar la infraestructura actualmente alojada en Supabase a Railway.
- Reimplementar el backend TypeScript/NestJS en Go mediante una arquitectura modular, reutilizable y preparada para escalar.

**Recomendación:** avanzar primero con la auditoría, la migración de infraestructura y una medición de referencia del backend actual. Implementar después un módulo representativo en Go y comparar ambos backends antes de decidir una reimplementación completa. Si Neon Nova aún no tiene usuarios reales y el backend es relativamente pequeño, el momento puede ser favorable para migrarlo. Si la lógica ya es compleja, priorizar el lanzamiento y la rentabilidad antes de reescribirla.

**Alcance y limitaciones:** El repositorio contiene NestJS y Prisma en `apps/api_old/`, llamadas directas desde `apps/web` a Supabase Auth, tablas y funciones RPC, y migraciones en `supabase/migrations`. El proyecto requiere revisar ambos recorridos, la API NestJS y el acceso directo desde la web. Falta confirmar qué está desplegado, qué datos y usuarios existen, y cuánto consume cada servicio. Las proyecciones económicas son simulaciones.

## 2. ¿Por qué conviene o no conviene migrar a Go?

| Criterio | TypeScript + NestJS | Go |
|---|---|---|
| RAM en reposo | Runtime Node.js y dependencias residentes | Generalmente menor huella base |
| RAM y CPU bajo carga | Buen rendimiento; depende de implementación y concurrencia | Potencial de mayor eficiencia; debe medirse |
| Productividad inicial | Alta por la base existente y herramientas conocidas | Menor durante el aprendizaje y la migración |
| Arquitectura modular | NestJS proporciona módulos e inyección de dependencias | Paquetes, interfaces y composición explícita |
| Acceso a datos | Prisma y accesos directos de la web a Supabase | SQL tipado con sqlc y pgx/v5 |
| Contratos frontend/backend | Posibilidad de compartir tipos | OpenAPI y generación de tipos donde reduzca mantenimiento |
| Despliegue | Node.js y aplicación compilada | Binario nativo, habitualmente ligero |
| Riesgo a corto plazo | Bajo si se conserva la implementación | Regresiones y retrasos por reimplementación |

### Motivos a favor

- Reducir la memoria residente de cada backend, especialmente cuando las aplicaciones permanecen activas con tráfico esporádico.
- Disminuir potencialmente el consumo de CPU bajo carga y el costo marginal al añadir nuevos servicios.
- Adquirir conocimientos profesionales de Go, concurrencia, SQL, profiling, arquitectura y diseño de sistemas.
- Construir una plantilla reutilizable para futuros proyectos sin imponer un framework pesado.
- Aprovechar que el sistema todavía no está terminado para evitar una migración más costosa en el futuro.

### Motivos en contra

- La lógica de negocio, la autenticación y las integraciones no pueden traducirse automáticamente con garantías de equivalencia.
- El costo de desarrollo y mantenimiento puede superar el ahorro de infraestructura, especialmente para pocos clientes.
- Se pierde parte de la integración y de las convenciones que ofrece NestJS; deben elegirse librerías y patrones equivalentes.
- PostgreSQL, archivos, tráfico, backups y servicios externos seguirán generando costos aunque el backend use Go.
- La eficiencia de Go no garantiza escalabilidad ni seguridad: consultas SQL ineficientes, errores de concurrencia, falta de índices y pools sobredimensionados pueden anular sus ventajas.

**Criterio de decisión:** migrar si el piloto demuestra un ahorro relevante en el costo total, no solo en RAM, y si el esfuerzo no compromete el lanzamiento. El aprendizaje y la futura reutilización pueden justificar la inversión incluso cuando el ahorro inmediato sea pequeño, pero deben tratarse como objetivos separados.

## 3. Arquitectura objetivo

Usar un **monolito modular organizado por funcionalidad (feature-based)**, con un solo binario y un solo servicio de API inicialmente. Cada funcionalidad reúne su transporte HTTP, sus reglas y su SQL. Los módulos colaboran a través de operaciones explícitas y cada uno es responsable de sus escrituras.

Aplicar una **arquitectura hexagonal pragmática**. Echo queda en el borde HTTP y las reglas de negocio reciben el `context.Context` estándar y datos propios de la funcionalidad. Usar constructores y dependencias concretas por defecto. Definir interfaces pequeñas del lado consumidor cuando permitan probar una regla importante, aislar una integración o sustituir una implementación que realmente varía.

**Menos es más.** Usar KISS para mantener simples los flujos, DRY cuando se repite la misma regla y YAGNI para postergar infraestructura y abstracciones. Echo aporta enrutamiento, middleware, binding y manejo centralizado de errores. `sqlc` genera el acceso tipado desde el SQL que el equipo escribe y revisa. Mantener SQL y transacciones visibles en los recorridos que las necesitan. La simplicidad también se mide en el tiempo para desarrollar, operar y entender el sistema.

```mermaid
flowchart TD
    U[Usuarios] --> F[Frontend web]
    F --> A[API Go con Echo - Railway]
    subgraph Backend [Monolito modular]
        A --> M1[Identidad y acceso]
        A --> M2[Modulos de negocio]
        A --> M3[Integraciones]
    end
    M1 --> DB[(PostgreSQL - Railway)]
    M2 --> DB
    M2 --> S[Object Storage S3]
    M3 --> E[Servicios externos]
```

El frontend SPA puede seguir en su alojamiento estático durante la migración. El repositorio incluye `apps/web/vercel.json`, pero falta confirmar el despliegue activo. Evaluar el hosting por separado si aparece SSR o lógica de servidor.

| Área | Propuesta |
|---|---|
| Backend | Go + Echo para HTTP |
| Base de datos | PostgreSQL |
| Acceso a datos | sqlc con `sql_package: "pgx/v5"`, driver pgx/v5 y un pool pgxpool por proceso |
| Migraciones | Goose para el historial de destino, después de reconciliar y establecer un baseline |
| Contratos | OpenAPI para contratos. `oapi-codegen` cuando reduzca duplicación y sea compatible con la versión elegida de Echo |
| Identidad | Proveedor OIDC o solución de autenticación auditada, según necesidades |
| Autorización | RBAC y controles por recurso/tenant |
| Logs y métricas | slog, métricas de Railway; OpenTelemetry cuando aporte valor |
| Pruebas | testing, httptest, Testcontainers, k6 |
| Contenedores y CI/CD | Docker, GitHub Actions, Railway |
| Archivos | Railway Buckets con URLs firmadas, si son adecuados |
| Caché, colas y workers | Incorporar únicamente ante necesidades verificadas |

### Estructura propuesta

Implementar la API Go en `apps/api/` y consultar la API anterior en `apps/api_old/` durante la transición. Los nombres de funcionalidades son ejemplos a contrastar con el inventario.

```text
apps/api/
├── cmd/api/main.go
├── internal/
│   ├── catalog/
│   │   ├── http.go
│   │   ├── service.go
│   │   ├── queries.sql
│   │   └── db/               # sqlc genera código aquí
│   ├── orders/
│   ├── auth/
│   └── platform/             # configuración, pool y HTTP comunes
├── api/openapi.yaml
├── migrations/
├── sqlc.yaml
├── Dockerfile
├── go.mod
└── go.sum
```

Usar `main.go` para crear el pool, componer dependencias y registrar las rutas. Configurar `sqlc` por funcionalidad con el esquema de destino como fuente común. Crear cada archivo o paquete cuando tenga responsabilidades concretas. Un CRUD simple puede usar las consultas generadas desde su implementación de funcionalidad. Cuando hay reglas, permisos o transacciones, mantener esa lógica explícita y evitar que estructuras de Echo o de persistencia definan el contrato público.

### Errores HTTP centralizados

Los handlers y middlewares de Echo devuelven errores. Registrar un único `e.HTTPErrorHandler` que use `errors.Is` y `errors.As` para mapearlos y preserve los formatos pactados. El código de negocio expresa el problema en sus propios términos. En persistencia, traducir `pgx.ErrNoRows` a un error de funcionalidad cuando signifique que falta un recurso y distinguir conflictos esperados de fallas inesperadas.

| Caso | Respuesta típica |
|---|---|
| Entrada inválida | 400, o 422 si así lo exige el contrato |
| Credenciales ausentes o inválidas | 401 |
| Identidad válida sin permiso sobre el recurso o tenant | 403, o 404 si el contrato oculta la existencia |
| Recurso inexistente | 404 |
| Conflicto de negocio o unicidad esperada | 409 |
| Error inesperado | 500 con mensaje público genérico |

Si falta el tenant, el código depende de la causa. La falta de credenciales corresponde a 401. La falta de acceso con identidad verificada corresponde a 403. Un selector obligatorio ausente en una solicitud válida puede corresponder a 400. Usar DTOs de entrada explícitos para el binding y validar después de decodificar. Respetar respuestas ya enviadas y registrar la causa interna con el identificador de solicitud, evitando tokens, datos personales y detalles SQL en la respuesta. [Echo — manejo de errores](https://echo.labstack.com/guide/error-handling/)

### Pool PostgreSQL y escalado por mediciones

Crear un `pgxpool.Pool` por proceso. Leer `DATABASE_URL` desde secretos, usar la red privada en Railway y definir `DB_MAX_CONNS` como entero positivo por entorno. Parsear con `pgxpool.ParseConfig`, asignar `config.MaxConns` antes de `pgxpool.NewWithConfig` y verificar conectividad con un timeout. Para el piloto, probar un máximo de 5 por réplica siempre que el presupuesto de la base lo admita. Mantener mínimos en cero hasta observar una necesidad. Cerrar el pool tras drenar las solicitudes al apagar. [pgxpool — configuración y estadísticas](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool)

```text
Presupuesto API = límite efectivo − slots reservados − otras conexiones − margen
DB_MAX_CONNS × procesos simultáneos de API ≤ presupuesto API
```

Consultar `SHOW max_connections`, los slots reservados aplicables y cualquier límite de rol, base o intermediario. Contar procesos con pool durante despliegues solapados y conexiones de NestJS, migraciones, administración y otros servicios. Por ejemplo, con 30 conexiones presupuestadas para la API y hasta 3 procesos simultáneos, el tope por proceso es 10. Un tope superior requiere revisar el presupuesto y comprobar que PostgreSQL soporta la concurrencia. [PostgreSQL — configuración de conexiones](https://www.postgresql.org/docs/current/runtime-config-connection.html)

Empezar con una réplica y una API stateless. Guardar sesiones que requieran persistencia, archivos y estado durable fuera del proceso. Medir CPU y RAM de la API y de la base, p95, tasa de errores, conexiones activas, espera o cancelaciones al adquirirlas, consultas lentas y costo mensual. Si la API se satura y PostgreSQL tiene margen observado, probar una segunda réplica y repetir la misma carga. Si el cuello está en SQL o PostgreSQL, revisar índices, transacciones, consultas y presupuesto del pool antes de sumar réplicas. Conservar el cambio si mejora el objetivo acordado de latencia o capacidad con un costo admisible. [Railway — escalado](https://docs.railway.com/deployments/scaling) · [Railway — métricas](https://docs.railway.com/observability/metrics)

### Reutilización entre proyectos

Después de validar el piloto y estabilizar un arranque de proyecto, crear un **GitHub Template Repository** con composición mínima, manejo de errores, configuración, health check y CI. Mantener secretos, datos, reglas de Neon Nova y migraciones de negocio fuera de la plantilla. Cada nuevo repositorio parte de una copia propia. [GitHub — repositorios plantilla](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-template-repository)

Extraer un **módulo Go versionado** cuando la misma capacidad ya se use en al menos dos proyectos y tenga una API estable, pruebas y un responsable de sus cambios. Mantener pocos módulos compartidos y versionarlos para que cada producto adopte actualizaciones a su ritmo. [Go — publicación y versionado de módulos](https://go.dev/doc/modules/release-workflow)

## 4. Plan de migración de NestJS a Go

### Fase 0 — Auditoría del repositorio

Revisar `package.json`, lockfiles, configuración NestJS, controladores, servicios, DTOs, guards, dependencias Supabase, ORM o cliente SQL, scripts de migración, configuración Docker, CI/CD y pruebas. Revisar también el frontend para detectar llamadas directas a Supabase.

Generar una matriz por módulo con endpoints, dependencias, reglas de negocio, estado, pruebas, esfuerzo y riesgo. No copiar ni publicar credenciales de `.env`.

### Fase 1 — Preservar comportamiento

- Exportar OpenAPI desde NestJS si Swagger está configurado; completarlo si faltan contratos.
- Documentar códigos HTTP, formato de errores, JSON, paginación, validaciones, permisos y autenticación.
- Crear pruebas de caracterización del comportamiento correcto, con casos de éxito, error y acceso no autorizado.
- Conservar el backend actual como referencia; no borrar código antes de la validación.

### Fase 2 — Infraestructura y persistencia

- Migrar Supabase según el alcance de la sección 5, preferentemente en un entorno de prueba independiente.
- Conectar NestJS a Railway PostgreSQL si es viable sin cambios mayores y medir su costo real.
- Mantener una sola autoridad para aplicar migraciones. No ejecutar migraciones históricas sobre un esquema existente sin establecer un baseline.
- Reutilizar el SQL compatible de Prisma y Supabase. Comparar los modelos que mapean a `nn_customers`, `nn_orders` y `nn_order_items` con la base real antes de elegir el esquema de destino. Revisar también los comportamientos que Prisma implementa fuera de la base.

### Fase 3 — Piloto Go

Implementar un módulo representativo con Echo, una lectura, una escritura, validaciones, autorización y una transacción si corresponde. Catálogo público más una operación administrativa acotada es un candidato. Usar `sqlc` con pgxpool y documentar el contrato HTTP. Incorporar `oapi-codegen` solo si simplifica ese contrato.

Medir en Railway con datos equivalentes y configuración comparable. No utilizar ambos backends contra la misma BD de producción durante pruebas de escritura.

### Fase 4 — Reimplementación por módulos

Trabajar en una rama independiente, por ejemplo `feat/go-backend-migration`. Mantener ambos backends en el repositorio mientras dure la transición; evitar dos despliegues permanentes si no son necesarios. Migrar módulos en orden de dependencias y validar cada incremento. Si ya hay usuarios reales y la transición no puede ser atómica, evaluar Strangler Fig con enrutamiento selectivo.

### Fase 5 — Validación y sustitución

Ejecutar pruebas unitarias, de integración, de contrato, E2E y de seguridad. Verificar que el frontend siga funcionando, definir `/healthz` y readiness, configurar logs y backups, y preparar rollback. Si hubo escrituras tras el cambio, el rollback requiere compatibilidad de esquema y reconciliación de datos; cambiar la imagen por sí solo no revierte la BD.

### Cómo ejecutar y explicar cada fase

Trabajar sobre un cambio verificable por vez. Antes de editar, explicar el objetivo, el recorrido afectado y cómo se comprobará. Al cerrar, informar qué cambió, por qué, qué evidencia produjo la prueba y qué queda pendiente. En el piloto de catálogo, seguir una consulta desde la pantalla hasta Echo y el SQL generado, comparar la respuesta pública con la actual y mostrar qué autorización protege su edición.

### Equivalencias tecnológicas

| NestJS / TypeScript | Go propuesto |
|---|---|
| Modules | Paquetes por funcionalidad |
| Controllers | Handlers Echo |
| Services | Servicios de aplicación / casos de uso |
| DTOs | Structs y código generado |
| Guards e interceptors | Middleware y políticas explícitas |
| Inyección de dependencias | Constructores y composición |
| Prisma | SQL revisado + sqlc + pgx/v5 y pgxpool |
| Jest | testing + httptest; Testify opcional |
| Swagger | OpenAPI con generación opcional |

Usar Codex para análisis y reimplementación incremental, no para una traducción masiva sin pruebas. La lógica funcional, los permisos y la semántica de las consultas requieren revisión humana.

## 5. Migración de Supabase a Railway

El inventario inicial confirma sesiones de Supabase Auth en el panel, consultas directas de la web a tablas y las RPC `nn_catalog` y `nn_checkout_details`. También hay políticas RLS y funciones `SECURITY DEFINER` en las migraciones. Antes del corte, rastrear cada llamada hasta su reemplazo y conservar la distinción entre acceso público, sesión autenticada y operaciones de administración. Confirmar por separado el uso real de Storage, Realtime y Edge Functions.

| Componente posible | Sustitución o estrategia |
|---|---|
| PostgreSQL | PostgreSQL en Railway; dump/restore compatible y verificación de esquema |
| Supabase Auth | Google OpenID Connect y sesiones en PostgreSQL, según el [ADR de identidad](../../../context/adr/0002-identidad-del-panel.md) |
| Storage | Railway Buckets (S3), copia de archivos y actualización de URLs/metadatos |
| RLS | PostgreSQL RLS, adaptando roles y contexto de identidad; pruebas de aislamiento |
| PostgREST | Endpoints equivalentes en el backend, si se usa directamente |
| Realtime | WebSockets/SSE u otro servicio, solo si es necesario |
| Edge Functions | Backend o workers equivalentes, si existen |
| Cron, webhooks y extensiones | Inventario y sustitución según compatibilidad |

Si únicamente se utiliza PostgreSQL, la transición debería ser relativamente directa. Si el frontend depende de Auth, Storage o PostgREST, la migración tiene un alcance mayor. No asumir que restaurar `auth.users` restaura el servicio de autenticación: hay que tratar contraseñas, sesiones, tokens, OAuth, MFA, recuperación de cuentas y usuarios existentes explícitamente.

Evitar desplegar el stack completo de Supabase sobre Railway por defecto: implica múltiples servicios y podría incrementar RAM, CPU y mantenimiento. Puede ser viable si la aplicación depende intensivamente de sus APIs, pero requiere una comparación de costo y riesgo.

### Checklist de transferencia

- [ ] Inventariar esquemas, funciones, extensiones, triggers, roles y políticas RLS.
- [ ] Crear un respaldo lógico compatible con el destino y probar su restauración en una BD aislada. Para recuperación operativa en Railway, probar también el mecanismo de backup elegido y su alcance por entorno.
- [ ] Validar recuentos, integridad referencial, secuencias, permisos y consultas críticas.
- [ ] Transferir archivos por separado; verificar checksums, referencias y permisos.
- [ ] Resolver identidad, sesiones y accesos antes de cambiar el frontend.
- [ ] Configurar red privada API–PostgreSQL, secretos y rotación de credenciales.
- [ ] Planificar ventana de corte o sincronización de cambios si hay escrituras activas.
- [ ] Mantener origen recuperable hasta verificar el destino y su backup.

Antes de elegir almacenamiento, verificá el soporte vigente de versionado, object lock y cifrado. Para archivos sensibles, validar requisitos de cifrado y recuperación antes de adoptarlos; considerar cifrado en la aplicación u otro proveedor si corresponde. Usar URLs prefirmadas y evitar servir grandes archivos a través de la API cuando sea posible.

## 6. Modelo de costos de Railway

Tarifas documentadas para servicios en contenedores, en USD:

| Recurso | Precio |
|---|---:|
| RAM | 10 por GB-mes |
| CPU | 20 por vCPU-mes |
| Volúmenes persistentes | 0,15 por GB-mes |
| Backups de volumen | 0,15 por GB-mes incremental facturable |
| Egress de servicios | 0,05 por GB |
| Object Storage | 0,015 por GB-mes |
| Hobby | 5 mensuales, con 5 de uso incluido |
| Pro | 20 mensuales, con 20 de uso incluido |

Para producción comercial, evaluar Pro, que Railway orienta a desarrolladores profesionales. Los recursos se cobran según uso medido, incluyendo memoria residente cuando no hay solicitudes. Un servicio activo 24/7 no paga necesariamente una vCPU completa: se factura el consumo de CPU. El egress de buckets es gratuito según la documentación, pero el egress de los servicios hacia los buckets o usuarios sí puede facturarse. El almacenamiento de buckets se redondea según las reglas de facturación del workspace.

Para los recursos cubiertos por el crédito, la factura se aproxima a:

```text
Costo_uso = 10 × RAM_GB_promedio + 20 × vCPU_promedio
          + 0.15 × (GB_volumen + GB_backup_incremental)
          + 0.05 × GB_egress + 0.015 × GB_bucket

Factura_Railway ≈ max(cuota_plan, costo_uso_total)
```

El mínimo se aplica al workspace/suscripción, no a cada cliente ni backend dentro del mismo workspace. Fórmula aproximada para un ciclo de 30 días, antes de impuestos, redondeos y otros cargos.

### Escenario A — Un proyecto pequeño, activo 24/7

Valores hipotéticos en GB y vCPU promedio mensual, usando conversión decimal aproximada. Se mantiene la misma BD para comparar exclusivamente el efecto del backend.

| Concepto | NestJS | Go |
|---|---:|---:|
| RAM backend (0,150 / 0,025 GB) | 1,50 | 0,25 |
| CPU backend (0,020 / 0,010 vCPU) | 0,40 | 0,20 |
| RAM PostgreSQL (0,25 GB) | 2,50 | 2,50 |
| CPU PostgreSQL (0,025 vCPU) | 0,50 | 0,50 |
| Volumen BD (2 GB) | 0,30 | 0,30 |
| Backups incrementales (1 GB) | 0,15 | 0,15 |
| Object Storage (2 GB) | 0,03 | 0,03 |
| Egress (5 GB) | 0,25 | 0,25 |
| **Uso total mensual estimado** | **5,63** | **4,18** |

Ahorro estimado: USD 1,45 por proyecto al mes (USD 17,40 al año), aproximadamente 26% del costo total de recursos, no 83% como en la RAM del backend aislada. Con el plan mínimo, el ahorro facturado puede ser inferior o nulo.

### Escenario B — Un proyecto con mayor actividad

| Concepto | NestJS | Go |
|---|---:|---:|
| RAM backend (0,35 / 0,10 GB) | 3,50 | 1,00 |
| CPU backend (0,10 / 0,06 vCPU) | 2,00 | 1,20 |
| RAM y CPU PostgreSQL (0,5 GB; 0,1 vCPU) | 7,00 | 7,00 |
| Volumen y backups (8 GB en total) | 1,20 | 1,20 |
| Object Storage (10 GB) | 0,15 | 0,15 |
| Egress (30 GB) | 1,50 | 1,50 |
| **Uso total mensual estimado** | **15,35** | **12,05** |

Ahorro potencial: USD 3,30 mensuales. A USD 20 de ingreso, quedarían USD 7,95 con Go antes de otros costos, siempre que no corresponda distribuir un mínimo superior de suscripción.

## 7. Rentabilidad de la cuota de USD 20

Supuesto: un proyecto pequeño independiente por cliente, todos en un workspace Pro, sin servicios adicionales, utilizando los consumos del escenario A.

| Clientes | Ingresos / mes | Factura NestJS | Factura Go | Margen de infraestructura NestJS | Margen de infraestructura Go |
|---:|---:|---:|---:|---:|---:|
| 1 | 20,00 | 20,00 | 20,00 | 0,00 | 0,00 |
| 3 | 60,00 | 20,00 | 20,00 | 40,00 | 40,00 |
| 5 | 100,00 | 28,15 | 20,90 | 71,85 | 79,10 |
| 10 | 200,00 | 56,30 | 41,80 | 143,70 | 158,20 |
| 20 | 400,00 | 112,60 | 83,60 | 287,40 | 316,40 |

Margen de infraestructura = ingresos menos factura de Railway. **No equivale a ganancia neta**: faltan dominios, impuestos, comisiones de cobro, soporte, trabajo de mantenimiento, backups externos, identidad, correo, APIs de terceros y cualquier otro servicio. Tampoco se contemplan descuentos, impagos ni picos de tráfico.

Objetivo sugerido: mantener un costo directo total promedio de USD 5–6 por cliente para disponer de USD 14–15 (70–75% de margen de contribución) antes de costos fijos y trabajo propio. Definir límites de almacenamiento, uso y soporte acordes con la cuota y un plan superior para consumos mayores. No prometer disponibilidad garantizada sin infraestructura y operación adecuadas.

### Estrategia para escalar la cartera

- Un backend por producto y múltiples tenants cuando varios clientes usan el mismo producto; esto permite repartir costos base, siempre que se garantice aislamiento y que los clientes admitan ese modelo.
- Para aplicaciones distintas, mantener servicios separados; evaluar compartir un servidor PostgreSQL con bases y roles separados solo cuando el riesgo operativo, la seguridad y el aislamiento lo permitan.
- No compartir credenciales privilegiadas ni una base sin separación efectiva. Un PostgreSQL compartido aumenta el impacto de fallos y dificulta recuperación independiente.
- Empezar con una instancia por backend y usar el criterio de escalado de la sección 3. Medir también PostgreSQL antes de decidir si conviene añadir réplicas.
- Monitorizar y alertar sobre el presupuesto; un límite duro puede detener servicios o impedir acceso a archivos, por lo que no sustituye las alertas.
- Medir costos por proyecto/tenant, restringir conexiones y paginar consultas; usar índices y red privada. Apagar entornos de prueba no utilizados, no el entorno productivo que debe operar 24/7.

### Punto de equilibrio de migración

```text
Meses_de_recuperacion = costo_de_migracion / ahorro_mensual_real
```

Ejemplo ilustrativo: 20 horas valoradas a USD 10/hora = USD 200 de inversión. Si la reducción marginal de costos es USD 1,45 por proyecto al mes, con 10 proyectos equivalentes se recuperaría en aproximadamente 13,8 meses, una vez superado el mínimo del plan. Con solo un cliente en Pro, el ahorro efectivo podría ser cero. Considerar por separado el valor de aprender Go y de reutilizar la plantilla.

## 8. Benchmark y criterios de aceptación

Ejecutar NestJS y Go en condiciones equivalentes: misma región, versión y configuración de PostgreSQL, volumen de datos, límites de pool, funcionalidades y respuestas. Medir una sola réplica por backend inicialmente. Registrar el commit, la configuración y la mezcla de tráfico para repetir la prueba. Medir también espera y cancelaciones del pool y uso de conexiones en PostgreSQL.

| Prueba | Métricas |
|---|---|
| Sin tráfico durante 30–60 minutos | RAM promedio, CPU promedio, conexiones y costo proyectado |
| Carga representativa sostenida | RAM, CPU, RPS, p50/p95/p99, errores y consultas SQL |
| Rampa de 100, 200, 500 y 1.000 usuarios virtuales, si es pertinente | Saturación, errores, latencia y capacidad |
| Reposo posterior a carga | Memoria retenida y comportamiento del GC |
| Observación 24–72 horas y ciclo mensual posterior | Costo real, estabilidad y variabilidad |

Usuarios virtuales no equivalen a solicitudes por segundo ni a clientes activos; definir tiempos de espera y mezcla de operaciones representativa. Registrar también el costo de DB, backups y egress. Evitar carga sobre producción.

Criterios propuestos: equivalencia funcional y de seguridad; sin regresiones relevantes de latencia o errores; reducción medible de recursos; costo de migración recuperable dentro del horizonte comercial elegido (por ejemplo, 12–24 meses), o justificación explícita por aprendizaje y reutilización. Verificar backups mediante restauraciones reales.

## 9. Decisión y próximos pasos

1. Auditar Neon Nova y levantar inventario de Supabase.
2. Migrar a Railway en entorno de prueba y establecer costo base de NestJS, PostgreSQL y almacenamiento.
3. Implementar el piloto Go sin modificar el backend original.
4. Comparar consumo, costo total, productividad, seguridad y compatibilidad con el frontend.
5. Decidir si terminar Neon Nova en Go o mantener NestJS y aplicar Go en proyectos nuevos.
6. Crear el GitHub Template tras validar la arquitectura en un proyecto real. Versionar módulos Go cuando la reutilización esté comprobada.

**Conclusión:** Go puede mejorar el margen de una cartera de aplicaciones activas 24/7, pero la mayor oportunidad suele estar en combinar la eficiencia del backend con la reutilización de arquitectura, el dimensionamiento de PostgreSQL, la consolidación prudente de servicios y el control del costo por cliente. No reescribir todos los proyectos por adelantado; priorizar los que aporten más valor económico y técnico.

## 10. Referencias oficiales

Tarifas y funcionalidades consultadas el 5 de diciembre de 2026; sujetas a cambios.

- [Railway — Pricing Plans](https://docs.railway.com/pricing/plans): tarifas, planes y crédito incluido.
- [Railway — Understanding Your Bill](https://docs.railway.com/pricing/understanding-your-bill): consumo en reposo, facturación y red privada.
- [Railway — PostgreSQL](https://docs.railway.com/databases/postgresql): despliegue y configuración.
- [Railway — Backups](https://docs.railway.com/volumes/backups): recuperación y costo incremental.
- [Railway — Storage Buckets](https://docs.railway.com/storage-buckets): compatibilidad y limitaciones S3.
- [Railway — Storage Buckets Billing](https://docs.railway.com/storage-buckets/billing): almacenamiento y egress.
- [Supabase — Restore a Platform Project to Self-Hosted](https://supabase.com/docs/guides/self-hosting/restore-from-platform): aspectos de restauración en Supabase autogestionado; no es una guía directa para PostgreSQL sin Supabase.
- [Supabase — Backup and Restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore): datos, esquemas y consideraciones de migración.
- [Go — Organizing a Go module](https://go.dev/doc/modules/layout): organización de repositorios.
- [Echo — manejo de errores](https://echo.labstack.com/guide/error-handling/)
- [sqlc — uso con pgx](https://docs.sqlc.dev/en/latest/guides/using-go-and-pgx.html)
- [pgxpool — documentación de Go](https://pkg.go.dev/github.com/jackc/pgx/v5/pgxpool)
- [oapi-codegen — generador de contratos](https://github.com/oapi-codegen/oapi-codegen)
- [Railway — healthchecks](https://docs.railway.com/deployments/healthchecks)
- [NestJS — OpenAPI](https://docs.nestjs.com/openapi/introduction): documentación de API.
