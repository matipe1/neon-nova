# Web de Neon Nova

SPA de React, TypeScript y Vite con catálogo público y panel. Instalá dependencias con `pnpm --dir apps/web install` desde la raíz. Usá `pnpm --dir apps/web dev` para trabajar con la configuración del entorno, o [el modo demo](../../README.md#arranque-local) para probar con datos locales.

## Configuración

- `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` se usan en el panel actual y los recorridos que todavía leen Supabase.
- `VITE_WHATSAPP_NUMBER` recibe el número del negocio con código de país y solo dígitos.
- `VITE_STOREFRONT_API_URL` selecciona la URL base de Go para catálogo y checkout. En un entorno de prueba, configurala con la API de ese entorno y habilitá el origen exacto en `CHECKOUT_WEB_ORIGIN` del servidor Go. Si falta la URL, la web usa Supabase. El modo demo conserva su almacenamiento local.

Para preparar PostgreSQL y probar el checkout, seguí la [guía de la API](../api/README.md). Antes de activar el checkout Go para clientes reales, verificá que el panel pueda leer y gestionar los pedidos guardados por Go. El [contrato del checkout](../../context/adr/0001-contrato-checkout-publico.md) describe las respuestas que espera la web.

Consultá [las instrucciones de trabajo](AGENTS.md) y [los criterios de interfaz](DESIGN.md).
