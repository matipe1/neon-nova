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
       coalesce(quoted_total::text, '')::text AS quoted_total, coalesce(agreed_total::text, '')::text AS agreed_total
FROM nn_orders
WHERE id = sqlc.arg(order_id)::uuid;

-- name: ListOrderItems :many
SELECT position, product_id, variant_id, item_name, quantity,
       unit_sale_price::text AS unit_sale_price, notes
FROM nn_order_budget_items
WHERE order_id = sqlc.arg(order_id)::uuid
UNION ALL
SELECT position, product_id, variant_id, item_name, quantity,
       unit_sale_price::text AS unit_sale_price, notes
FROM nn_order_items
WHERE order_id = sqlc.arg(order_id)::uuid
  AND NOT EXISTS (SELECT 1 FROM nn_order_budget_items WHERE order_id = sqlc.arg(order_id)::uuid)
ORDER BY position;

-- name: CreateManualOrder :one
SELECT nn_create_manual_order(sqlc.arg(payload)::jsonb)::jsonb;

-- name: UpdateOrderBudget :one
SELECT nn_update_order_budget(sqlc.arg(order_id)::uuid, sqlc.arg(payload)::jsonb)::text;

-- name: ChangeOrderStatus :one
SELECT nn_change_order_status(sqlc.arg(order_id)::uuid, sqlc.arg(version)::integer, sqlc.arg(status)::text)::text;
