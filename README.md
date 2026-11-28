# neon-nova
Business management platform for Neon Nova, featuring a custom calculator for LED frames and printing services, alongside an integrated product catalog.

## Catálogo y pedidos

La web usa las variables de Supabase de `apps/web` y `VITE_WHATSAPP_NUMBER` con código de país y solo dígitos (por ejemplo, formato `549…`). Aplicá `supabase/migrations/20261128000100_storefront.sql` al proyecto de Supabase que usa la aplicación. Para editar productos y pedidos, el usuario de Supabase debe tener `app_metadata.role = admin`.

En **Panel → Inventario → Productos** podés gestionar las categorías, fotos, precios, presentaciones y publicación. Los productos sin precio aparecen como **A cotizar**. La migración incluye el Chop de Boca con ese estado. Los pedidos anteriores que quedaron guardados localmente siguen disponibles en su navegador original.

Para probar con datos locales, ejecutá `pnpm --dir apps/web dev:demo` y abrí `http://127.0.0.1:4179/catalogo`. En la demo el pedido queda en el navegador y podés revisarlo en `/orders`.
