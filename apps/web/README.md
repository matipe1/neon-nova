# Web de Neon Nova

SPA de React, TypeScript y Vite con catálogo público y panel. Instalá dependencias con `pnpm --dir apps/web install` desde la raíz. Usá `pnpm --dir apps/web dev` para trabajar con la configuración del entorno, o [el modo demo](../../README.md#arranque-local) para probar con datos locales.

## Configuración

- `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` se usan en el panel actual y los recorridos que todavía leen Supabase.
- `VITE_WHATSAPP_NUMBER` recibe el número del negocio con código de país y solo dígitos.
- `VITE_STOREFRONT_API_URL` selecciona la URL base de Go para catálogo y checkout. En un entorno de prueba, configurala con la API de ese entorno y habilitá el origen exacto en `CHECKOUT_WEB_ORIGIN` del servidor Go. Si falta la URL, la web usa Supabase. El modo demo conserva su almacenamiento local.

Para preparar PostgreSQL y probar el checkout, seguí la [guía de la API](../api/README.md). Antes de activar el checkout Go para clientes reales, verificá que el panel pueda leer y gestionar los pedidos guardados por Go. El [contrato del checkout](../../context/adr/0001-contrato-checkout-publico.md) describe las respuestas que espera la web.

Consultá [las instrucciones de trabajo](AGENTS.md) y [los criterios de interfaz](DESIGN.md).

## Activación de Railway

`VITE_GOOGLE_PANEL_AUTH=true` activa los recorridos web conectados a Go. Definí `PANEL_WEB_ORIGIN` y `PANEL_API_ORIGIN` en Vercel para el mismo entorno del despliegue. La [configuración de Vercel](vercel.mjs) reenvía las rutas de catálogo, checkout, sesión y administración desde el dominio de la web hacia Railway. Si omitís los orígenes en Preview, se usan los del piloto actual. En producción se requieren orígenes explícitos y una API distinta de la de preproducción.

Antes del corte, aplicá las migraciones en el entorno de destino y verificá en Preview el catálogo público, checkout, login, pedido manual, presupuesto, confirmación, cobro, devolución y cierre de sesión. También verificá las ediciones de catálogo y los ajustes de materiales. Las credenciales de Google y PostgreSQL se configuran en Railway. Para confirmar el retiro del sistema anterior, comprobá las integraciones externas y los despliegues que todavía lo consumen.
