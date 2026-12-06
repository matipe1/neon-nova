-- +goose Up

CREATE INDEX nn_orders_created_id ON nn_orders (created_at DESC, id DESC);
CREATE INDEX nn_orders_status_created_id ON nn_orders (status, created_at DESC, id DESC);
