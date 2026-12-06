-- name: ListOrders :many
SELECT o.id::text AS id, o.reference, o.source, o.status, o.submitted_name,
       o.submitted_phone, o.created_at, coalesce(o.agreed_total, o.quoted_total, o.total_price)::text AS total_price,
       o.is_paid,
       coalesce((SELECT string_agg(i.item_name || ' × ' || i.quantity, ', ' ORDER BY i.position)
                 FROM (
                     SELECT item_name, quantity, position FROM nn_order_budget_items WHERE order_id = o.id
                     UNION ALL
                     SELECT item_name, quantity, position FROM nn_order_items WHERE order_id = o.id
                       AND NOT EXISTS (SELECT 1 FROM nn_order_budget_items WHERE order_id = o.id)
                 ) i), '')::text AS items_summary
FROM nn_orders o
WHERE (sqlc.narg(status)::text IS NULL OR o.status = sqlc.narg(status)::text)
  AND (sqlc.narg(before_date)::timestamptz IS NULL OR
       (o.created_at, o.id) < (sqlc.narg(before_date)::timestamptz, sqlc.narg(before_id)::uuid))
ORDER BY o.created_at DESC, o.id DESC
LIMIT sqlc.arg(page_size)::integer;

-- name: GetOrder :one
SELECT id::text AS id, reference, source, status, submitted_name, submitted_phone,
       customer_notes, delivery_preference, payment_preference, created_at, updated_at,
       coalesce(agreed_total, quoted_total, total_price)::text AS total_price, is_paid, version,
       internal_notes, CASE WHEN source = 'CATALOG' THEN total_price::text ELSE '' END AS original_web_total,
       coalesce(quoted_total::text, '')::text AS quoted_total, coalesce(agreed_total::text, '')::text AS agreed_total,
       (coalesce(agreed_total, quoted_total, total_price) - ledger.collected)::text AS balance,
       ledger.movements::jsonb AS payments, lines.items::jsonb AS items
FROM nn_orders o
CROSS JOIN LATERAL (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
               'id', id, 'refund_of', refund_of, 'amount', amount::text, 'method', method,
               'occurred_at', occurred_at, 'notes', notes
           ) ORDER BY occurred_at, id), '[]'::jsonb) AS movements,
           coalesce(sum(CASE WHEN refund_of IS NULL THEN amount ELSE -amount END), 0) AS collected
    FROM nn_order_payments WHERE order_id = o.id
) ledger
CROSS JOIN LATERAL (
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'position', i.position, 'product_id', i.product_id, 'variant_id', i.variant_id,
        'item_name', i.item_name, 'quantity', i.quantity, 'unit_sale_price', i.unit_sale_price::text,
        'notes', i.notes
    ) ORDER BY i.position), '[]'::jsonb) AS items
    FROM (
        SELECT position, product_id, variant_id, item_name, quantity, unit_sale_price, notes
        FROM nn_order_budget_items WHERE order_id = o.id
        UNION ALL
        SELECT position, product_id, variant_id, item_name, quantity, unit_sale_price, notes
        FROM nn_order_items WHERE order_id = o.id
          AND NOT EXISTS (SELECT 1 FROM nn_order_budget_items WHERE order_id = o.id)
    ) i
) lines
WHERE o.id = sqlc.arg(order_id)::uuid;

-- name: CreateManualOrder :one
SELECT nn_create_manual_order(sqlc.arg(payload)::jsonb)::jsonb;

-- name: UpdateOrderBudget :one
SELECT nn_update_order_budget(sqlc.arg(order_id)::uuid, sqlc.arg(payload)::jsonb)::text;

-- name: ChangeOrderStatus :one
SELECT nn_change_order_status(sqlc.arg(order_id)::uuid, sqlc.arg(version)::integer, sqlc.arg(status)::text)::text;

-- name: RecordOrderPayment :one
SELECT nn_record_order_payment(sqlc.arg(order_id)::uuid, sqlc.narg(refund_of)::uuid, sqlc.arg(payload)::jsonb)::jsonb;

-- name: CompleteOrder :one
SELECT nn_complete_order(sqlc.arg(order_id)::uuid, sqlc.arg(version)::integer, sqlc.arg(materials)::jsonb)::text;
