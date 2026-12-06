-- +goose Up

CREATE TABLE nn_materials (
    id uuid PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('filaments', 'supplies')),
    name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 180),
    brand text,
    material_type text,
    color text,
    unit text NOT NULL CHECK (unit IN ('grams', 'ml', 'unit')),
    unit_cost numeric NOT NULL CHECK (unit_cost >= 0),
    stock numeric NOT NULL CHECK (stock >= 0),
    low_stock numeric NOT NULL CHECK (low_stock >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz,
    CHECK (kind <> 'filaments' OR unit = 'grams')
);

CREATE INDEX nn_materials_active_kind_name ON nn_materials (kind, name) WHERE archived_at IS NULL;
