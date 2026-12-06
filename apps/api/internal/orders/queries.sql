-- name: ListOrders :many
SELECT o.id::text AS id, o.reference, o.source, o.status, o.submitted_name,
       o.submitted_phone, o.created_at, o.total_price::text AS total_price,
       o.is_paid,
       coalesce((SELECT string_agg(i.item_name || ' × ' || i.quantity, ', ' ORDER BY i.position)
                 FROM nn_order_items i WHERE i.order_id = o.id), '')::text AS items_summary
FROM nn_orders o
WHERE (sqlc.narg(status)::text IS NULL OR o.status = sqlc.narg(status)::text)
  AND (sqlc.narg(before_date)::timestamptz IS NULL OR
       (o.created_at, o.id) < (sqlc.narg(before_date)::timestamptz, sqlc.narg(before_id)::uuid))
ORDER BY o.created_at DESC, o.id DESC
LIMIT sqlc.arg(page_size)::integer;

-- name: GetOrder :one
SELECT id::text AS id, reference, source, status, submitted_name, submitted_phone,
       customer_notes, delivery_preference, payment_preference, created_at, updated_at,
       total_price::text AS total_price, is_paid
FROM nn_orders
WHERE id = sqlc.arg(order_id)::uuid;

-- name: ListOrderItems :many
SELECT position, product_id, variant_id, item_name, quantity,
       unit_sale_price::text AS unit_sale_price, notes
FROM nn_order_items
WHERE order_id = sqlc.arg(order_id)::uuid
ORDER BY position;
