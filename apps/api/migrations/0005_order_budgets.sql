-- +goose Up

ALTER TABLE nn_orders
    ADD COLUMN version integer NOT NULL DEFAULT 1,
    ADD COLUMN quoted_total numeric,
    ADD COLUMN agreed_total numeric,
    ADD COLUMN internal_notes text;

ALTER TABLE nn_order_items ALTER COLUMN product_id DROP NOT NULL;

CREATE TABLE nn_order_budget_items (
    order_id uuid NOT NULL REFERENCES nn_orders(id) ON DELETE CASCADE,
    position integer NOT NULL,
    product_id text,
    variant_id text,
    item_name text NOT NULL,
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    unit_sale_price numeric NOT NULL CHECK (unit_sale_price > 0),
    notes text,
    PRIMARY KEY (order_id, position)
);

-- +goose StatementBegin
CREATE FUNCTION nn_create_manual_order(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
    order_key uuid := (payload->>'request_id')::uuid;
    fingerprint bytea := sha256(convert_to(payload::text, 'UTF8'));
    saved public.nn_orders%ROWTYPE;
    total numeric;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(order_key::text, 0));
    SELECT * INTO saved FROM public.nn_orders WHERE id = order_key;
    IF FOUND THEN
        IF saved.source <> 'MANUAL' OR saved.checkout_signature <> fingerprint THEN
            RETURN jsonb_build_object('conflict', true);
        END IF;
        RETURN jsonb_build_object('id', saved.id, 'reference', saved.reference, 'created', false);
    END IF;

    SELECT sum((line->>'quantity')::integer * (line->>'unit_sale_price')::numeric)
    INTO total FROM jsonb_array_elements(payload->'items') AS entries(line);

    INSERT INTO public.nn_orders (id, checkout_signature, submitted_name, submitted_phone,
        internal_notes, source, status, total_price, quoted_total)
    VALUES (order_key, fingerprint, payload->>'customer_name', payload->>'customer_phone',
        nullif(payload->>'internal_notes', ''), 'MANUAL', 'BUDGETED', total, total)
    RETURNING * INTO saved;

    INSERT INTO public.nn_order_items (order_id, position, product_id, variant_id,
        item_name, quantity, unit_sale_price, notes)
    SELECT order_key, position::integer, nullif(line->>'product_id', ''),
        nullif(line->>'variant_id', ''), line->>'item_name', (line->>'quantity')::integer,
        (line->>'unit_sale_price')::numeric, nullif(line->>'notes', '')
    FROM jsonb_array_elements(payload->'items') WITH ORDINALITY AS entries(line, position);

    RETURN jsonb_build_object('id', saved.id, 'reference', saved.reference, 'created', true);
END;
$$;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE FUNCTION nn_update_order_budget(order_key uuid, payload jsonb) RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
    saved public.nn_orders%ROWTYPE;
    total numeric;
BEGIN
    SELECT * INTO saved FROM public.nn_orders WHERE id = order_key FOR UPDATE;
    IF NOT FOUND THEN RETURN 'not_found'; END IF;
    IF saved.version <> (payload->>'version')::integer OR saved.status NOT IN ('UNCONFIRMED', 'BUDGETED') THEN
        RETURN 'conflict';
    END IF;

    DELETE FROM public.nn_order_budget_items WHERE order_id = order_key;
    INSERT INTO public.nn_order_budget_items (order_id, position, product_id, variant_id,
        item_name, quantity, unit_sale_price, notes)
    SELECT order_key, position::integer, nullif(line->>'product_id', ''),
        nullif(line->>'variant_id', ''), line->>'item_name', (line->>'quantity')::integer,
        (line->>'unit_sale_price')::numeric, nullif(line->>'notes', '')
    FROM jsonb_array_elements(payload->'items') WITH ORDINALITY AS entries(line, position);

    SELECT sum(quantity * unit_sale_price) INTO total FROM public.nn_order_budget_items WHERE order_id = order_key;
    UPDATE public.nn_orders SET quoted_total = total, status = 'BUDGETED',
        internal_notes = nullif(payload->>'internal_notes', ''), updated_at = now(), version = version + 1
    WHERE id = order_key;
    RETURN 'updated';
END;
$$;
-- +goose StatementEnd

REVOKE EXECUTE ON FUNCTION nn_create_manual_order(jsonb), nn_update_order_budget(uuid, jsonb) FROM PUBLIC;
