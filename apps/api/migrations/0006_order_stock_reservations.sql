-- +goose Up

CREATE TABLE nn_finished_stock (
    product_id text NOT NULL REFERENCES nn_products(id),
    variant_id text NOT NULL DEFAULT '',
    available integer NOT NULL CHECK (available >= 0),
    PRIMARY KEY (product_id, variant_id)
);

CREATE TABLE nn_order_reservations (
    order_id uuid NOT NULL REFERENCES nn_orders(id),
    product_id text NOT NULL,
    variant_id text NOT NULL,
    quantity integer NOT NULL CHECK (quantity > 0),
    released_at timestamptz,
    PRIMARY KEY (order_id, product_id, variant_id),
    FOREIGN KEY (product_id, variant_id) REFERENCES nn_finished_stock(product_id, variant_id)
);

-- +goose StatementBegin
CREATE FUNCTION nn_change_order_status(order_key uuid, expected_version integer, new_status text) RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
    saved public.nn_orders%ROWTYPE;
    line record;
BEGIN
    SELECT * INTO saved FROM public.nn_orders WHERE id = order_key FOR UPDATE;
    IF NOT FOUND THEN RETURN 'not_found'; END IF;
    IF saved.version <> expected_version OR new_status IS NULL OR NOT (
        (saved.status IN ('UNCONFIRMED', 'BUDGETED') AND new_status IN ('CONFIRMED', 'REJECTED')) OR
        (saved.status = 'CONFIRMED' AND new_status IN ('COMPLETED', 'CANCELLED'))
    ) THEN
        RETURN 'conflict';
    END IF;

    IF new_status = 'CONFIRMED' THEN
        FOR line IN
            WITH chosen AS (
                SELECT product_id, variant_id, quantity FROM public.nn_order_budget_items WHERE order_id = order_key
                UNION ALL
                SELECT product_id, variant_id, quantity FROM public.nn_order_items WHERE order_id = order_key
                  AND NOT EXISTS (SELECT 1 FROM public.nn_order_budget_items WHERE order_id = order_key)
            )
            SELECT chosen.product_id, chosen.variant_id, p.id IS NOT NULL AS product_exists,
                   chosen.variant_id IS NULL OR v.value IS NOT NULL AS variant_exists,
                   coalesce(v.value->>'fulfillment', p.data->>'fulfillment', 'MADE_TO_ORDER') AS fulfillment,
                   CASE WHEN v.value ? 'fulfillment' THEN coalesce(chosen.variant_id, '') ELSE '' END AS stock_variant,
                   sum(chosen.quantity)::integer AS quantity
            FROM chosen
            LEFT JOIN public.nn_products p ON p.id = chosen.product_id
            LEFT JOIN LATERAL (
                SELECT value FROM jsonb_array_elements(coalesce(p.data->'variants', '[]'::jsonb)) AS variant(value)
                WHERE value->>'id' = chosen.variant_id
                LIMIT 1
            ) v ON true
            WHERE chosen.product_id IS NOT NULL
            GROUP BY chosen.product_id, chosen.variant_id, p.id, p.data, v.value
            ORDER BY chosen.product_id, stock_variant, chosen.variant_id
        LOOP
            IF NOT line.product_exists OR NOT line.variant_exists THEN
                RAISE EXCEPTION 'invalid_order_product' USING ERRCODE = 'P0001';
            END IF;
            IF line.fulfillment = 'STOCK_ONLY' THEN
                UPDATE public.nn_finished_stock SET available = available - line.quantity
                WHERE product_id = line.product_id AND variant_id = line.stock_variant AND available >= line.quantity;
                IF NOT FOUND THEN RAISE EXCEPTION 'insufficient_order_stock' USING ERRCODE = 'P0001'; END IF;

                INSERT INTO public.nn_order_reservations (order_id, product_id, variant_id, quantity)
                VALUES (order_key, line.product_id, line.stock_variant, line.quantity)
                ON CONFLICT (order_id, product_id, variant_id) DO UPDATE
                SET quantity = nn_order_reservations.quantity + excluded.quantity;
            END IF;
        END LOOP;
    ELSIF new_status = 'CANCELLED' THEN
        FOR line IN
            SELECT product_id, variant_id, quantity FROM public.nn_order_reservations
            WHERE order_id = order_key AND released_at IS NULL ORDER BY product_id, variant_id
        LOOP
            UPDATE public.nn_finished_stock SET available = available + line.quantity
            WHERE product_id = line.product_id AND variant_id = line.variant_id;
        END LOOP;
        UPDATE public.nn_order_reservations SET released_at = now() WHERE order_id = order_key AND released_at IS NULL;
    END IF;

    UPDATE public.nn_orders SET status = new_status, updated_at = now(), version = version + 1,
        agreed_total = CASE WHEN new_status = 'CONFIRMED' THEN coalesce(quoted_total, total_price) ELSE agreed_total END
    WHERE id = order_key;
    RETURN 'updated';
END;
$$;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE OR REPLACE FUNCTION nn_create_manual_order(payload jsonb) RETURNS jsonb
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

    IF payload->>'status' = 'CONFIRMED' THEN
        PERFORM public.nn_change_order_status(saved.id, saved.version, 'CONFIRMED');
    END IF;
    RETURN jsonb_build_object('id', saved.id, 'reference', saved.reference, 'created', true);
END;
$$;
-- +goose StatementEnd

REVOKE EXECUTE ON FUNCTION nn_change_order_status(uuid, integer, text) FROM PUBLIC;
