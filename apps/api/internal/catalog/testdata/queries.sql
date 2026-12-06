-- name: GetPublicCatalog :one
SELECT jsonb_build_object(
    'categories', COALESCE((
        SELECT jsonb_agg(to_jsonb(c) ORDER BY c.name)
        FROM nn_categories c
        WHERE c.published
    ), '[]'::jsonb),
    'products', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
            'id', p.id,
            'slug', p.slug,
            'category_id', p.category_id,
            'name', p.data->'name',
            'description', p.data->'description',
            'images', COALESCE(p.data->'images', '[]'::jsonb),
            'sale_price', p.data->'sale_price',
            'available', COALESCE(p.data->>'available', 'true') = 'true',
            'variants', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'id', v.entry->'id',
                    'name', v.entry->'name',
                    'price', v.entry->'price'
                ) ORDER BY v.position)
                FROM jsonb_array_elements(COALESCE(p.data->'variants', '[]'::jsonb))
                    WITH ORDINALITY AS v(entry, position)
            ), '[]'::jsonb)
        ) ORDER BY p.data->>'name')
        FROM nn_products p
        JOIN nn_categories c ON c.id = p.category_id
        WHERE p.published AND c.published
    ), '[]'::jsonb)
)::jsonb AS catalog;