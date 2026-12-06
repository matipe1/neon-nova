-- +goose Up

CREATE TABLE nn_order_material_usage (
    order_id uuid NOT NULL REFERENCES nn_orders(id),
    material_id uuid NOT NULL REFERENCES nn_materials(id),
    quantity numeric NOT NULL CHECK (quantity > 0),
    unit text NOT NULL,
    unit_cost numeric NOT NULL CHECK (unit_cost >= 0),
    recorded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (order_id, material_id)
);

-- +goose StatementBegin
CREATE FUNCTION nn_complete_order(order_key uuid, expected_version integer, materials jsonb) RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
    result text;
    line record;
    used_unit text;
    used_cost numeric;
BEGIN
    result := public.nn_change_order_status(order_key, expected_version, 'COMPLETED');
    IF result <> 'updated' THEN RETURN result; END IF;

    FOR line IN
        SELECT (entry->>'material_id')::uuid AS id, sum((entry->>'quantity')::numeric) AS quantity
        FROM jsonb_array_elements(materials) AS list(entry)
        GROUP BY (entry->>'material_id')::uuid ORDER BY id
    LOOP
        UPDATE public.nn_materials SET stock = stock - line.quantity, updated_at = clock_timestamp()
        WHERE id = line.id AND archived_at IS NULL AND stock >= line.quantity
        RETURNING unit, unit_cost INTO used_unit, used_cost;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'insufficient_order_materials' USING ERRCODE = 'P0001';
        END IF;
        INSERT INTO public.nn_order_material_usage (order_id, material_id, quantity, unit, unit_cost)
        VALUES (order_key, line.id, line.quantity, used_unit, used_cost);
    END LOOP;
    RETURN result;
END;
$$;
-- +goose StatementEnd

REVOKE EXECUTE ON FUNCTION nn_complete_order(uuid, integer, jsonb) FROM PUBLIC;
