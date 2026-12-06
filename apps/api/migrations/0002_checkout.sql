-- +goose Up

CREATE SEQUENCE nn_order_reference_seq;

CREATE TABLE nn_orders (
    id uuid PRIMARY KEY,
    reference text NOT NULL UNIQUE DEFAULT ('NN-' || nextval('nn_order_reference_seq')::text),
    checkout_signature bytea NOT NULL,
    submitted_name text NOT NULL,
    submitted_phone text NOT NULL,
    customer_notes text,
    delivery_preference text,
    payment_preference text,
    source text NOT NULL DEFAULT 'CATALOG',
    status text NOT NULL DEFAULT 'UNCONFIRMED',
    is_paid boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    total_price numeric NOT NULL CHECK (total_price > 0),
    total_cost numeric
);

CREATE TABLE nn_order_items (
    order_id uuid NOT NULL REFERENCES nn_orders(id) ON DELETE CASCADE,
    position integer NOT NULL,
    product_id text NOT NULL,
    variant_id text,
    item_name text NOT NULL,
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    unit_sale_price numeric NOT NULL CHECK (unit_sale_price > 0),
    unit_cost numeric,
    notes text,
    PRIMARY KEY (order_id, position)
);

-- Serialize attempts by ID and save the receipt and its item snapshots atomically.
-- +goose StatementBegin
CREATE FUNCTION nn_create_checkout(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
    attempt uuid := (payload->>'request_id')::uuid;
    signature bytea := sha256(convert_to(payload::text, 'UTF8'));
    saved public.nn_orders%ROWTYPE;
    line jsonb;
    product jsonb;
    variant jsonb;
    item_name text;
    price numeric;
    cost numeric;
    quantity integer;
    items jsonb := '[]'::jsonb;
    total numeric := 0;
    total_cost numeric := 0;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtextextended(attempt::text, 0));
    SELECT * INTO saved FROM public.nn_orders WHERE id = attempt;

    IF FOUND THEN
        IF saved.checkout_signature <> signature THEN
            RETURN jsonb_build_object('code', 'ATTEMPT_CONFLICT');
        END IF;
        RETURN jsonb_build_object('reference', saved.reference, 'total', saved.total_price, 'created', false);
    END IF;

    FOR line IN SELECT value FROM jsonb_array_elements(payload->'lines') LOOP
        SELECT p.data INTO product
        FROM public.nn_products p
        JOIN public.nn_categories c ON c.id = p.category_id
        WHERE p.id = line->>'productId' AND p.published AND c.published
            AND coalesce(p.data->>'available', 'true') = 'true'
        FOR SHARE OF p, c;

        IF NOT FOUND THEN
            RETURN jsonb_build_object('code', 'CATALOG_CHANGED');
        END IF;

        item_name := product->>'name';
        price := (product->>'sale_price')::numeric;
        cost := (product->>'unit_cost')::numeric;
        IF jsonb_array_length(coalesce(product->'variants', '[]'::jsonb)) > 0 THEN
            SELECT value INTO variant FROM jsonb_array_elements(product->'variants')
            WHERE value->>'id' = line->>'variantId';
            IF NOT FOUND THEN
                RETURN jsonb_build_object('code', 'CATALOG_CHANGED');
            END IF;
            item_name := item_name || ' · ' || (variant->>'name');
            price := (variant->>'price')::numeric;
            IF variant ? 'unit_cost' THEN
                cost := (variant->>'unit_cost')::numeric;
            END IF;
        ELSIF line->>'variantId' <> '' THEN
            RETURN jsonb_build_object('code', 'CATALOG_CHANGED');
        END IF;

        IF price IS NULL OR price <= 0 OR price <> (line->>'price')::numeric THEN
            RETURN jsonb_build_object('code', 'CATALOG_CHANGED');
        END IF;

        quantity := (line->>'quantity')::integer;
        total := total + price * quantity;
        total_cost := total_cost + cost * quantity;
        items := items || jsonb_build_array(jsonb_build_object(
            'product_id', line->>'productId', 'variant_id', nullif(line->>'variantId', ''),
            'item_name', item_name, 'quantity', quantity,
            'unit_sale_price', price, 'unit_cost', cost, 'notes', nullif(line->>'notes', '')
        ));
    END LOOP;

    INSERT INTO public.nn_orders (
        id, checkout_signature, submitted_name, submitted_phone, customer_notes,
        delivery_preference, payment_preference, total_price, total_cost
    ) VALUES (
        attempt, signature, payload->>'customer', payload->>'phone', nullif(payload->>'notes', ''),
        nullif(payload->>'delivery', ''), nullif(payload->>'payment', ''), total, total_cost
    ) RETURNING * INTO saved;

    INSERT INTO public.nn_order_items (
        order_id, position, product_id, variant_id, item_name, quantity, unit_sale_price, unit_cost, notes
    )
    SELECT attempt, position::integer, item->>'product_id', item->>'variant_id',
        item->>'item_name', (item->>'quantity')::integer, (item->>'unit_sale_price')::numeric,
        (item->>'unit_cost')::numeric, item->>'notes'
    FROM jsonb_array_elements(items) WITH ORDINALITY AS entries(item, position);

    RETURN jsonb_build_object('reference', saved.reference, 'total', saved.total_price, 'created', true);
END;
$$;
-- +goose StatementEnd

REVOKE EXECUTE ON FUNCTION nn_create_checkout(jsonb) FROM PUBLIC;
