# Flujo de pedidos acordado

Estas reglas orientan la migración. El checkout Go guarda solicitudes. La gestión de pedidos, reservas, consumo de materiales y cobros parciales queda pendiente de migrar o desarrollar.

| Momento | Regla |
| --- | --- |
| El cliente envía el carrito | Se guarda una solicitud **Sin confirmar** con el total original. La web abre WhatsApp con la referencia del recibo para coordinar. |
| El taller carga un pedido | Puede guardarlo como **Presupuestado** o **Confirmado**, según lo que ya coordinó con el cliente. |
| El taller revisa una solicitud | Puede ajustar el presupuesto antes de confirmar. El total original de la web y el importe acordado se conservan por separado. Las solicitudes rechazadas salen de la vista de trabajo y quedan en el historial. |
| El taller confirma | Se reservan las unidades ya fabricadas que correspondan. Si cancela antes de entregar, las unidades reservadas que no se entregaron vuelven a estar disponibles. |
| Termina la fabricación | Se registra y descuenta el material realmente consumido. |
| Entra un pago | Cada seña o pago genera un ingreso una sola vez. El saldo depende de los cobros y es independiente del estado del pedido. |
| Se devuelve dinero | Cancelar y devolver son operaciones distintas. Se puede devolver todo, una parte o nada. Finanzas conserva el cobro original y registra la devolución efectiva por separado. |

El catálogo web ofrece productos comprables con precio. Los trabajos a medida se consultan por WhatsApp y el taller puede crear un presupuesto desde el panel.

El [ADR del checkout](../context/adr/0001-contrato-checkout-publico.md) define el contrato HTTP. Los [requisitos originales](requirements-spec.md) conservan la propuesta inicial para el resto del producto.
