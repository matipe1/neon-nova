-- +goose Up

CREATE TABLE nn_finance_categories (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    type text NOT NULL CHECK (type IN ('INCOME', 'OUTCOME')),
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (type, name)
);

INSERT INTO nn_finance_categories (id, name, type, is_active) VALUES
    ('00000000-0000-4000-8000-000000000101', 'Cobros de pedidos', 'INCOME', false),
    ('00000000-0000-4000-8000-000000000102', 'Devoluciones de pedidos', 'OUTCOME', false),
    ('00000000-0000-4000-8000-000000000103', 'Otros ingresos', 'INCOME', true),
    ('00000000-0000-4000-8000-000000000104', 'Materiales e insumos', 'OUTCOME', true),
    ('00000000-0000-4000-8000-000000000105', 'Otros gastos', 'OUTCOME', true);

CREATE TABLE nn_finance_entries (
    id uuid PRIMARY KEY,
    category_id uuid NOT NULL REFERENCES nn_finance_categories(id),
    amount numeric NOT NULL CHECK (amount > 0),
    description text NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 500),
    date date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    voided_at timestamptz
);

CREATE INDEX nn_finance_entries_date ON nn_finance_entries (date DESC, id) WHERE voided_at IS NULL;

CREATE VIEW nn_finance_transactions AS
SELECT a.id::text AS id, c.type, a.amount, c.id AS category_id, c.name AS category,
    a.description, a.date, NULL::uuid AS order_id, a.created_at
FROM nn_finance_entries a JOIN nn_finance_categories c ON c.id = a.category_id
WHERE a.voided_at IS NULL
UNION ALL
SELECT p.order_id::text || '/' || p.id::text, c.type, p.amount, c.id, c.name,
    c.name || ' · ' || o.reference, (p.occurred_at AT TIME ZONE 'America/Argentina/Cordoba')::date,
    p.order_id, p.occurred_at
FROM nn_order_payments p JOIN nn_orders o ON o.id = p.order_id
JOIN nn_finance_categories c ON c.id = CASE WHEN p.refund_of IS NULL
    THEN '00000000-0000-4000-8000-000000000101'::uuid
    ELSE '00000000-0000-4000-8000-000000000102'::uuid END;
