---
status: proposed
---

# Esquema de partida en Railway

El [esquema Prisma anterior](../../apps/api_old/prisma/schema.prisma) y las [migraciones de Supabase](../../supabase/migrations/) contienen definiciones que afectan a clientes y pedidos. Falta comprobar qué esquema y datos existen en cada entorno desplegado.

**Pregunta.** ¿Qué esquema y qué datos tomamos como punto de partida para el corte a Railway?

**Recomendación.** Partir de una restauración aislada del esquema y los datos que usa la web, contrastarla con Prisma y registrar un único baseline de destino. Validar tablas, funciones, permisos y consultas críticas antes de elegir qué conservar. Goose ya aplica y registra el historial de Go en preproducción. Para el corte queda pendiente reconciliar el esquema y los datos que usa la web. Si el entorno actual no tiene datos que conservar, evaluar reconstruirlo a partir del esquema reconciliado y verificar los mismos recorridos.
