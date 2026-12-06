-- +goose Up

-- +goose StatementBegin
CREATE FUNCTION nn_save_catalog_product(payload jsonb) RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
    product_key text := payload->>'id';
    saved public.nn_products%ROWTYPE;
    fields jsonb := payload->'data' || jsonb_build_object('updated_at', clock_timestamp());
    stock record;
    current_stock integer;
BEGIN
    SELECT * INTO saved FROM public.nn_products WHERE id = product_key FOR UPDATE;
    IF FOUND THEN
        IF (payload->>'create')::boolean OR saved.data->>'updated_at' IS DISTINCT FROM payload->>'expected_at' THEN
            RETURN 'conflict';
        END IF;
        UPDATE public.nn_products SET data = fields, category_id = (payload->>'category_id')::uuid,
            published = (payload->>'published')::boolean WHERE id = product_key;
    ELSE
        IF NOT (payload->>'create')::boolean THEN RETURN 'not_found'; END IF;
        INSERT INTO public.nn_products (id, slug, category_id, published, data)
        VALUES (product_key, payload->>'slug', (payload->>'category_id')::uuid, (payload->>'published')::boolean, fields);
    END IF;

    FOR stock IN
        SELECT entry->>'variant_id' AS variant_id, (entry->>'available')::integer AS available,
               (entry->>'expected')::integer AS expected
        FROM jsonb_array_elements(coalesce(nullif(payload->'stock', 'null'::jsonb), '[]'::jsonb)) AS entries(entry)
        ORDER BY entry->>'variant_id'
    LOOP
        INSERT INTO public.nn_finished_stock (product_id, variant_id, available)
        VALUES (product_key, stock.variant_id, 0) ON CONFLICT DO NOTHING;

        SELECT available INTO current_stock FROM public.nn_finished_stock
        WHERE product_id = product_key AND variant_id = stock.variant_id FOR UPDATE;
        IF stock.expected IS NOT NULL AND current_stock <> stock.expected THEN
            RAISE EXCEPTION 'catalog_stock_changed' USING ERRCODE = 'P0001';
        END IF;
        UPDATE public.nn_finished_stock SET available = stock.available
        WHERE product_id = product_key AND variant_id = stock.variant_id;
    END LOOP;
    RETURN 'saved';
END;
$$;
-- +goose StatementEnd

REVOKE EXECUTE ON FUNCTION nn_save_catalog_product(jsonb) FROM PUBLIC;
