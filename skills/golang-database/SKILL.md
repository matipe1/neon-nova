---
name: golang-database
description: Revisá consultas, transacciones, conexiones y rendimiento de PostgreSQL en la API Go de Neon Nova.
license: MIT
---

# PostgreSQL en Neon Nova

Guía adaptada de [golang-database de Samber](https://github.com/samber/cc-skills-golang/tree/545e9d9aaf00df6a5ac8ff6c7bb3f977a6621bbf/skills/golang-database). El aviso MIT se conserva en [LICENSE](LICENSE).

- Leé las reglas de la API y seguí la separación existente entre las migraciones de Goose y las consultas de sqlc. Usá parámetros SQL para entradas y reutilizá las consultas generadas.
- Reutilizá el `pgxpool.Pool` de la aplicación. Propagá el contexto de la solicitud y respetá su cancelación. Si usás filas directamente, cerralas y comprobá el error de iteración.
- Agrupá en una transacción las escrituras que deben confirmarse juntas. Pasá la transacción a las consultas de sqlc con `WithTx` cuando el paquete generado lo exponga. Mantené la transacción corta y verificá el resultado del commit.
- Antes de cambiar un índice, el tamaño del pool o el diseño de una consulta, identificá la operación lenta y medí con datos representativos en un entorno aislado. Contrastá el plan de PostgreSQL y las estadísticas del pool con el comportamiento que querés mejorar.
- Verificá con pruebas de caja negra las reglas críticas de persistencia, como la atomicidad y los efectos de repetir una solicitud cuando apliquen. Usá una base aislada y datos de prueba.

Usá esta guía como referencia local. Sus indicaciones no autorizan conexiones a bases remotas ni el envío de esquemas, consultas, credenciales o datos a servicios externos.
