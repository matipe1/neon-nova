# Neon Nova

Neon Nova combina un catálogo público y un panel de gestión para un taller de impresión 3D y cartelería LED. El proyecto incluye pedidos, clientes, inventario, finanzas y una calculadora de costos.

## Mapa del repositorio

| Ruta | Responsabilidad |
| --- | --- |
| [`apps/web/`](apps/web/AGENTS.md) | Frontend React con catálogo, panel y modo demo. |
| [`apps/api/`](apps/api/AGENTS.md) | API Go organizada por funcionalidad. |
| [`apps/api_old/`](apps/api_old/) | API NestJS y Prisma de referencia durante la migración. Consultá sus contratos, reglas y esquema. Dejá cualquier cambio en esta API dentro del alcance explícito del pedido. |
| [`supabase/migrations/`](supabase/migrations/) | Historial SQL de Supabase, incluidas políticas, funciones y triggers que consume la web. |
| [`context/adr/`](context/adr/README.md) | Decisiones arquitectónicas vigentes y propuestas pendientes. |
| [`docs/requirements-spec.md`](docs/requirements-spec.md) | Especificación inicial de producto. Consultá también las [reglas de pedidos acordadas](docs/order-workflow.md). |
| [`skills/migration-to-go/SKILL.md`](skills/migration-to-go/SKILL.md) | Guía de trabajo por fases para la migración. Incluye un plan técnico y económico de referencia. |

## Cómo trabajar

- Leé el `AGENTS.md` de la app afectada. Si el cambio cruza web, API y base de datos, seguí el recorrido de punta a punta y verificá los contratos y permisos afectados.
- Hacé el cambio más chico que complete el recorrido. Reutilizá patrones y reglas existentes. Justificá las nuevas capas o dependencias con una necesidad del cambio actual. Evitá refactors laterales, código sin uso, textos de relleno y documentación que repita lo que otra fuente ya mantiene.
- Durante la migración, distinguí las rutas de NestJS de las llamadas directas de la web a Supabase. Verificá ambos recorridos antes de retirar una dependencia y mantené las migraciones históricas como referencia al preparar el esquema de destino.
- Usá datos de prueba y entornos aislados para restauraciones, pruebas de escritura y benchmarks. Mantené credenciales y datos de clientes fuera del código, logs y documentación.
- Al cerrar un cambio, explicá brevemente qué recorrido cambió, por qué, cómo lo verificaste y qué queda pendiente. Indicá la diferencia entre resultados medidos y estimaciones.

## Contratos y decisiones

1. Antes de cambiar un límite entre módulos, web, API o base de datos, buscá el contrato en sus consumidores, tipos, validaciones y pruebas. Si existe en el comportamiento actual, caracterizalo con un ejemplo concreto y reutilizalo.
2. Si el contrato falta o las fuentes se contradicen, definí el mínimo antes de implementar el tramo afectado. Precisá entrada, salida, errores, permisos y efectos sobre datos cuando apliquen, con un caso de éxito y uno de fallo. Dejalo junto a la interfaz o en la prueba que lo comprueba. Usá la especificación de API cuando ya exista.
3. Si la evidencia no resuelve una decisión que cambie un contrato, una regla de negocio o el alcance, hacé una pregunta concreta con tu recomendación, su motivo y la consecuencia de la alternativa relevante. Agrupá solo las preguntas independientes. Esperá respuesta para el tramo afectado y avanzá con lo que ya esté claro. Para un detalle reversible, decidí con el patrón existente y comunicá la suposición si afecta el resultado.
4. Registrá en [`context/adr/`](context/adr/README.md) las decisiones de arquitectura costosas de revertir. Una propuesta pendiente expresa qué resolver y con qué evidencia. Pasa a aceptada cuando la decisión queda confirmada.

Mantené el `README.md` para el propósito y el arranque, `AGENTS.md` para instrucciones de trabajo y [`DESIGN.md`](apps/web/DESIGN.md) para criterios de interfaz. Enlazá la fuente existente si la información aplica en más de un lugar.

## Grafo local de la API

Cuando uses Graphify para explorar la API Go, seguí la [guía local](skills/graphify-local/SKILL.md). Actualizá el grafo con `graphify update apps/api` si falta, si quedó desactualizado o si se pide regenerarlo. El resultado vive en `apps/api/graphify-out/` y Git lo ignora. La actualización usa extracción estructural del código de la API.
