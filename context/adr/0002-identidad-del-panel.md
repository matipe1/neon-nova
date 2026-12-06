---
status: accepted
---

# Identidad y acceso al panel

El panel actual usa Supabase Auth. La decisión para el panel nuevo es usar Google mediante OpenID Connect. Go verifica la identidad y Neon Nova decide quién puede entrar y qué puede hacer. El acceso inicial se habilita para una cuenta administradora autorizada. Supabase Auth se retira después de verificar el reemplazo en preproducción.

## Sesiones y permisos

- Validá el flujo de inicio de sesión con una biblioteca OIDC. Usá el identificador estable de Google (`sub`) para vincular la identidad autorizada con su cuenta de Neon Nova.
- Guardá en PostgreSQL el hash de un identificador de sesión aleatorio y su vencimiento. Enviá el identificador al navegador en una cookie `HttpOnly`, `Secure` y `SameSite=Lax`. La cookie viaja por HTTPS y queda limitada al dominio de la web.
- La web usa rutas del mismo origen. Vercel reenvía las rutas de autenticación y administración hacia Go en Railway. Verificá el encabezado `Origin` contra el origen configurado en las solicitudes autenticadas que modifican datos, incluido el cierre de sesión.
- Reutilizá un middleware de Echo para verificar la sesión. Cada ruta administrativa exige su permiso en Go. Por ejemplo, el listado de pedidos exige `orders:read`. Respondé `401` si falta una sesión válida y `403` si falta el permiso. Inicialmente se habilita el rol administrador. Los futuros roles reutilizan los mismos controles y se les asignan los permisos que correspondan.
- `POST /api/auth/logout` es idempotente. Go revoca la sesión en PostgreSQL antes de responder con la instrucción de borrar la cookie. Si la respuesta se pierde, se puede repetir el cierre. La web informa que el resultado está pendiente si no pudo confirmarlo.

## Verificación mínima

Antes de habilitar el panel nuevo, comprobá que la cuenta autorizada puede entrar y listar pedidos, que una cuenta sin autorización queda afuera y que la sesión deja de funcionar tras cerrar sesión, incluso si se repite el cierre con la cookie anterior.
