-- +goose Up

CREATE TABLE nn_categories (
    id uuid PRIMARY KEY,
    name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
    image text,
    published boolean NOT NULL DEFAULT true
);

CREATE UNIQUE INDEX nn_category_name
    ON nn_categories (lower(trim(name)));

CREATE TABLE nn_products (
    id text PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    category_id uuid REFERENCES nn_categories(id) ON DELETE SET NULL,
    published boolean NOT NULL DEFAULT false,
    data jsonb NOT NULL
);

CREATE INDEX nn_products_category ON nn_products (category_id);
