-- name: ListCategories :one
SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY name), '[]'::jsonb)::jsonb FROM nn_finance_categories c;

-- name: ListTransactions :one
SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY date DESC, created_at DESC, id), '[]'::jsonb)::jsonb
FROM nn_finance_transactions t;

-- name: CreateTransaction :execrows
INSERT INTO nn_finance_entries (id, category_id, amount, description, date)
SELECT sqlc.arg(id), c.id, sqlc.arg(amount), sqlc.arg(description), sqlc.arg(date)
FROM nn_finance_categories c
WHERE c.id = sqlc.arg(category_id) AND c.type = sqlc.arg(type) AND c.is_active;

-- name: GetTransaction :one
SELECT to_jsonb(t)::jsonb FROM nn_finance_transactions t WHERE t.id = sqlc.arg(id)::text;

-- name: VoidTransaction :execrows
UPDATE nn_finance_entries SET voided_at = coalesce(voided_at, now()) WHERE id = $1;
