# Flujo de pedidos acordado

Estas reglas orientan la migración. El checkout Go guarda solicitudes. La gestión de pedidos, reservas, consumo de materiales y cobros parciales queda pendiente de migrar o desarrollar.

| Momento | Regla |
| --- | --- |
| El cliente envía el carrito | Se guarda una solicitud **Sin confirmar** con el total original. La web abre WhatsApp con la referencia del recibo para coordinar. |
| El taller carga un pedido | Puede guardarlo como **Presupuestado** o **Confirmado**, según lo que ya coordinó con el cliente. |
| El taller revisa una solicitud | Puede ajustar el presupuesto antes de confirmar. El total original de la web, los precios cotizados y el importe acordado se guardan por separado. Los cambios de precio del catálogo aplican a pedidos nuevos. Las solicitudes rechazadas salen de la vista de trabajo y quedan en el historial. |
| El taller confirma | Se reservan las unidades de las líneas que se venden solo con stock. Si el stock es insuficiente, se conserva el estado anterior del pedido. Si cancela antes de entregar, las unidades reservadas que no se entregaron vuelven a estar disponibles. |
| Termina la fabricación | Se registra y descuenta el material realmente consumido. |
| Entra un pago | Las señas y los pagos parciales se registran después de confirmar el pedido. Si se intenta cobrar una solicitud sin confirmar o un presupuesto, la API debe responder `409`. El panel deshabilita la acción y muestra «Confirmá el pedido para registrar una seña». Cada seña o pago genera un ingreso una sola vez. El saldo depende de los cobros y es independiente del estado del pedido. |
| Se devuelve dinero | Cancelar y devolver son operaciones distintas. Se puede devolver todo, una parte o nada. Finanzas conserva el cobro original y registra la devolución efectiva por separado. |

## Estados y modalidad de venta

- Una solicitud web nace **Sin confirmar**. Una cotización en espera de aprobación queda **Presupuestada**. Una vez coordinado el pedido, puede pasar directamente a **Confirmado**. El flujo nuevo de Railway arranca con una base vacía y omite el estado **Pendiente**. Los pedidos históricos del sistema anterior quedan fuera de esta etapa.
- Configurá la modalidad de venta en el producto, o en la variante si su stock se gestiona por separado. **Solo con stock** exige unidades disponibles al confirmar. **Fabricación a pedido** admite la confirmación sin unidades terminadas. En un pedido mixto se comprueban todas las líneas de venta con stock antes de confirmar.
- El filamento vendido como producto puede ser **Solo con stock**. El filamento usado en fabricación se controla como insumo y su consumo se registra al finalizar la fabricación.

El catálogo web ofrece productos comprables con precio. Los trabajos a medida se consultan por WhatsApp y el taller puede crear un presupuesto desde el panel.

El [ADR del checkout](../context/adr/0001-contrato-checkout-publico.md) define el contrato HTTP. Los [requisitos originales](requirements-spec.md) conservan la propuesta inicial para el resto del producto.
