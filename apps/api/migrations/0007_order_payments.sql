-- +goose Up

CREATE TABLE nn_order_payments (
    order_id uuid NOT NULL REFERENCES nn_orders(id),
    id uuid NOT NULL,
    refund_of uuid,
    amount numeric NOT NULL CHECK (amount > 0),
    method text,
    occurred_at timestamptz NOT NULL,
    notes text,
    signature bytea NOT NULL,
    PRIMARY KEY (order_id, id),
    FOREIGN KEY (order_id, refund_of) REFERENCES nn_order_payments(order_id, id),
    CHECK ((refund_of IS NULL AND method IS NOT NULL) OR (refund_of IS NOT NULL AND method IS NULL))
);

CREATE INDEX nn_order_payments_history ON nn_order_payments (order_id, occurred_at, id);
CREATE INDEX nn_order_refunds_payment ON nn_order_payments (order_id, refund_of) WHERE refund_of IS NOT NULL;

-- +goose StatementBegin
CREATE FUNCTION nn_record_order_payment(order_key uuid, original_payment uuid, payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
    saved public.nn_orders%ROWTYPE;
    movement_key uuid := (payload->>'request_id')::uuid;
    fingerprint bytea := sha256(convert_to(jsonb_build_array(original_payment, payload)::text, 'UTF8'));
    movement public.nn_order_payments%ROWTYPE;
    amount_paid numeric := (payload->>'amount')::numeric;
    balance numeric;
    refundable numeric;
BEGIN
    SELECT * INTO saved FROM public.nn_orders WHERE id = order_key FOR UPDATE;
    IF NOT FOUND THEN RETURN jsonb_build_object('code', 'not_found'); END IF;

    SELECT * INTO movement FROM public.nn_order_payments WHERE order_id = order_key AND id = movement_key;
    IF FOUND AND movement.signature <> fingerprint THEN
        RETURN jsonb_build_object('code', 'conflict');
    END IF;

    SELECT coalesce(saved.agreed_total, saved.quoted_total, saved.total_price)
        - coalesce(sum(CASE WHEN refund_of IS NULL THEN amount ELSE -amount END), 0)
    INTO balance FROM public.nn_order_payments WHERE order_id = order_key;

    IF movement.id IS NOT NULL THEN
        RETURN jsonb_build_object('id', movement_key, 'balance', balance::text, 'created', false);
    END IF;
    IF original_payment IS NULL THEN
        IF saved.status <> 'CONFIRMED' THEN RETURN jsonb_build_object('code', 'not_confirmed'); END IF;
        IF amount_paid > balance THEN RETURN jsonb_build_object('code', 'over_balance'); END IF;
        balance := balance - amount_paid;
    ELSE
        SELECT amount INTO refundable FROM public.nn_order_payments
        WHERE order_id = order_key AND id = original_payment AND refund_of IS NULL;
        IF NOT FOUND THEN RETURN jsonb_build_object('code', 'not_found'); END IF;
        SELECT refundable - coalesce(sum(amount), 0) INTO refundable
        FROM public.nn_order_payments WHERE order_id = order_key AND refund_of = original_payment;
        IF amount_paid > refundable THEN RETURN jsonb_build_object('code', 'over_refund'); END IF;
        balance := balance + amount_paid;
    END IF;

    INSERT INTO public.nn_order_payments (order_id, id, refund_of, amount, method, occurred_at, notes, signature)
    VALUES (order_key, movement_key, original_payment, amount_paid, nullif(payload->>'method', ''),
        (payload->>'occurred_at')::timestamptz, nullif(payload->>'notes', ''), fingerprint);
    UPDATE public.nn_orders SET is_paid = balance = 0, updated_at = now()
    WHERE id = order_key;

    RETURN jsonb_build_object('id', movement_key, 'balance', balance::text, 'created', true);
END;
$$;
-- +goose StatementEnd

REVOKE EXECUTE ON FUNCTION nn_record_order_payment(uuid, uuid, jsonb) FROM PUBLIC;
