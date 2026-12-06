-- name: CreateCheckout :one
SELECT nn_create_checkout(sqlc.arg(payload)::jsonb)::jsonb AS result;
