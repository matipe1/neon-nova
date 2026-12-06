# Web de Neon Nova

SPA con React, TypeScript y Vite. TanStack Router organiza las rutas y TanStack Query gestiona el estado remoto donde ya está integrado.

## Dónde trabajar

- `src/routes/` contiene las rutas. Usá el mecanismo de generación de TanStack Router cuando cambien y tratá `src/routeTree.gen.ts` como archivo generado.
- `src/features/` reúne la lógica de cada funcionalidad. Seguí el patrón de los repositorios y servicios existentes para acceder a datos. Mantené la lógica de presentación en los componentes y reutilizá `src/components/` para elementos compartidos.
- `src/lib/supabase.ts` configura el cliente actual. La sesión del panel actual usa Supabase Auth. El objetivo y las reglas del reemplazo están en el [ADR de identidad](../../context/adr/0002-identidad-del-panel.md). Para migrar un flujo, rastreá sus consultas a tablas y RPC desde la funcionalidad antes de cambiar el transporte.

Para cambios de interfaz, consultá [`DESIGN.md`](DESIGN.md). Si cambia un intercambio de datos con la API, seguí el [acuerdo de contratos de la raíz](../../AGENTS.md#contratos-y-decisiones) antes de ajustar el consumidor.

## Comportamiento que hay que preservar

- Verificá por separado catálogo y checkout públicos, y operaciones administrativas del panel. El acceso de administración se autoriza del lado servidor o de la base de datos según el transporte vigente.
- En cambios de catálogo o pedidos, comprobá enlaces por slug, tratamiento de precios y trabajos a medida según el contrato del entorno, el recorrido hacia WhatsApp y la visibilidad del pedido en el panel según corresponda.
- Conservá el modo demo y los datos locales existentes del navegador cuando toques almacenamiento, pedidos o catálogo. Usá `dev:demo` para probar sin escribir en Supabase y un entorno de prueba para validar integraciones reales.
- Tratá las variables `VITE_*` como públicas. Las claves privilegiadas pertenecen al servidor.

## Verificación desde la raíz

- `pnpm --dir apps/web lint` para el análisis estático.
- `pnpm --dir apps/web build` para tipos y compilación.
- `pnpm --dir apps/web dev:demo` para probar en el navegador. El catálogo está en `http://127.0.0.1:4179/catalogo` y el listado de pedidos en `/orders`.
