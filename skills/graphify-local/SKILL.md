---
name: graphify-local
description: Consulta relaciones entre archivos y paquetes de la API Go con una instalación local de Graphify.
---

# Graphify para la API Go

Usá esta guía cuando se pida Graphify para ubicar dependencias, puntos de entrada o recorridos entre paquetes. Usá el binario ya instalado. Desde la raíz del repositorio:

```sh
graphify update apps/api
graphify query "catalog" --graph apps/api/graphify-out/graph.json
```

`update` usa extracción estructural de código. Limitá el análisis a `apps/api` y excluí credenciales y datos de clientes de cualquier entrada. Usá las consultas locales `query`, `path` o `explain` y confirmá las referencias en el código fuente.

Mantené fuera de este flujo el análisis semántico, el etiquetado con modelos, la descarga de URLs y la instalación de hooks. Los archivos generados quedan en `apps/api/graphify-out/` y son de uso local.

Si falta el binario o el grafo, recorré el código con las herramientas del repositorio.
