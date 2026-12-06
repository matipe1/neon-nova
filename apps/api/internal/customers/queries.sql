-- name: ListCustomers :one
SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY first_name, id), '[]'::jsonb)::jsonb
FROM nn_customers c;

-- name: ListCustomerOrders :one
SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'customer_id', o.customer_id, 'status', o.status,
    'is_paid', o.is_paid, 'created_at', o.created_at,
    'total_price', coalesce(o.agreed_total, o.quoted_total, o.total_price),
    'net_income', (SELECT coalesce(sum(CASE WHEN p.refund_of IS NULL THEN p.amount ELSE -p.amount END), 0)
                   FROM nn_order_payments p WHERE p.order_id = o.id)
) ORDER BY o.created_at DESC, o.id DESC), '[]'::jsonb)::jsonb
FROM nn_orders o
WHERE o.customer_id IS NOT NULL;

-- name: CreateCustomer :one
INSERT INTO nn_customers (first_name, last_name, phone, type, age, address, notes, alias)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
RETURNING id::text AS id;

-- name: UpdateCustomer :execrows
UPDATE nn_customers SET first_name = $1, last_name = $2, phone = $3, type = $4,
    age = $5, address = $6, notes = $7, alias = $8
WHERE id = $9 AND archived_at IS NULL;

-- name: ArchiveCustomer :execrows
UPDATE nn_customers SET archived_at = coalesce(archived_at, now()) WHERE id = $1;
