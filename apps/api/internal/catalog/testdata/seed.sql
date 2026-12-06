INSERT INTO nn_categories (id, name, published)
VALUES ('11111111-1111-4111-8111-111111111111', 'Hogar', true);

INSERT INTO nn_products (id, slug, category_id, published, data)
VALUES
    (
        'lampara-led',
        'lampara-led',
        '11111111-1111-4111-8111-111111111111',
        true,
        '{
            "name": "Lámpara LED",
            "description": "Lámpara impresa en 3D.",
            "sale_price": 9800.50,
            "variants": [
                {"id": "luz-calida", "name": "Luz cálida", "price": 10500.50}
            ]
        }'
    ),
    (
        'lampara-borrador',
        'lampara-borrador',
        '11111111-1111-4111-8111-111111111111',
        false,
        '{"name": "Lámpara borrador", "sale_price": 9000}'
    );