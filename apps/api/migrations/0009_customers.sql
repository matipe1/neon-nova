-- +goose Up

-- +goose StatementBegin
CREATE FUNCTION nn_customer_phone(phone text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path = pg_catalog AS $$
    SELECT regexp_replace(regexp_replace(phone, '[^0-9]', '', 'g'), '^(549|54)([0-9]{10})$', '\2');
$$;
-- +goose StatementEnd

CREATE TABLE nn_customers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name text NOT NULL CHECK (length(trim(first_name)) BETWEEN 1 AND 180),
    last_name text,
    phone text NOT NULL CHECK (length(nn_customer_phone(phone)) BETWEEN 7 AND 15),
    type text NOT NULL DEFAULT 'PARTICULAR' CHECK (type IN ('PARTICULAR', 'RESELLER')),
    age integer CHECK (age BETWEEN 0 AND 130),
    address text,
    notes text,
    alias text,
    created_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz
);

CREATE UNIQUE INDEX nn_customers_phone_key ON nn_customers (nn_customer_phone(phone));
ALTER TABLE nn_orders ADD COLUMN customer_id uuid REFERENCES nn_customers(id);
CREATE INDEX nn_orders_customer_id ON nn_orders (customer_id);

-- +goose StatementBegin
CREATE FUNCTION nn_link_order_customer() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
    IF NEW.customer_id IS NOT NULL OR (NEW.source = 'CATALOG' AND NEW.status <> 'CONFIRMED') OR
       length(public.nn_customer_phone(NEW.submitted_phone)) NOT BETWEEN 7 AND 15 THEN
        RETURN NEW;
    END IF;

    INSERT INTO public.nn_customers (first_name, phone)
    VALUES (NEW.submitted_name, NEW.submitted_phone)
    ON CONFLICT (public.nn_customer_phone(phone)) DO NOTHING;

    SELECT id INTO NEW.customer_id FROM public.nn_customers
    WHERE public.nn_customer_phone(phone) = public.nn_customer_phone(NEW.submitted_phone)
        AND archived_at IS NULL
        AND lower(trim(concat_ws(' ', first_name, last_name))) = lower(trim(NEW.submitted_name));
    RETURN NEW;
END;
$$;
-- +goose StatementEnd

CREATE TRIGGER nn_link_order_customer_before_write
BEFORE INSERT OR UPDATE OF status ON nn_orders
FOR EACH ROW EXECUTE FUNCTION nn_link_order_customer();
