---
status: accepted
---

# Contrato del checkout público

El [checkout web](../../apps/web/src/features/storefront/checkout.ts) llama a `nn_checkout_details` con un identificador de solicitud y recibe una referencia y un total. Al reemplazar la RPC por HTTP, la web necesita saber cómo actuar frente a un reintento o un precio que cambió.

## Decisión

El catálogo ofrece productos con precio. Los trabajos a medida se consultan por WhatsApp desde un acceso separado en el encabezado.

`POST /api/checkout` recibe el identificador de intento, los datos de contacto, las preferencias de entrega y pago, las notas y las líneas con producto, variante cuando corresponda, cantidad y precio esperado. La API comprueba el precio y la disponibilidad vigentes y calcula el total. Si guarda la solicitud, responde `201` con `{reference, total}`. La web usa el recibo para abrir WhatsApp con la referencia y el detalle.

La solicitud web queda sin confirmar y sin cobrar, con su total original. La confirmación, el importe acordado y la reserva de unidades se gestionan después desde el panel.

| Caso | Respuesta observable |
| --- | --- |
| Cambió el precio o la disponibilidad | `409 CATALOG_CHANGED`. La solicitud no se guarda. La web conserva el carrito y actualiza el catálogo. |
| Se repite el mismo intento con los mismos datos | Se devuelve el recibo original y queda una sola solicitud. |
| Se reutiliza el intento con otros datos | Se rechaza el pedido y se conserva la solicitud original. |
| Contacto o cantidades inválidos | `400` con el campo que se debe corregir. La web conserva el carrito. |

## Verificación mínima

Antes del handler, comprobar por HTTP el guardado con recibo, el rechazo por precio desactualizado sin escritura y el reintento que recupera el recibo sin duplicar la solicitud. Usar datos ficticios en una base aislada y verificar el pedido por una interfaz de lectura o por el estado persistido.

## Formato HTTP

La ruta es pública. El cuerpo reutiliza los nombres del checkout actual. Ejemplo con dos unidades de la lámpara de prueba:

```json
{"request_id":"b05166c8-31ec-460d-96f1-7ba2dcdd67ca","customer":"Cliente de prueba","phone":"1112345678","notes":"","delivery":"Retiro","payment":"Transferencia","lines":[{"productId":"lampara-led","variantId":"luz-calida","quantity":2,"notes":"","price":10500.50}]}
```

La primera respuesta es `201 {"reference":"NN-1","total":21001.00}`. Un reintento idéntico devuelve `200` con el recibo original. Si la clave ya se usó con otro contenido, devuelve `409 {"code":"ATTEMPT_CONFLICT"}`. Los datos inválidos devuelven `400` con `code: INVALID_CHECKOUT` y un campo, por ejemplo `lines[0].quantity`. El cliente debe interpretar el código, que es estable.

En el piloto, el catálogo y el checkout de la web de prueba apuntan al mismo entorno de Go. La disponibilidad en el panel sigue siendo un requisito para el corte de producción.
