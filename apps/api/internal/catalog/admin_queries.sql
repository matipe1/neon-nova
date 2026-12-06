-- name: GetAdminCatalog :one
SELECT jsonb_build_object(
    'categories', coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.name) FROM nn_categories c), '[]'::jsonb),
    'products', coalesce((
        SELECT jsonb_agg(p.data || jsonb_build_object(
            'id', p.id, 'slug', p.slug, 'category_id', coalesce(p.category_id::text, ''),
            'published', p.published, 'stock_quantity', coalesce(s.available, 0),
            'variants', coalesce((
                SELECT jsonb_agg(v.entry || jsonb_build_object('stock_quantity', coalesce(vs.available, 0)) ORDER BY v.position)
                FROM jsonb_array_elements(coalesce(p.data->'variants', '[]'::jsonb)) WITH ORDINALITY AS v(entry, position)
                LEFT JOIN nn_finished_stock vs ON vs.product_id = p.id AND vs.variant_id = v.entry->>'id'
            ), '[]'::jsonb)
        ) ORDER BY p.id)
        FROM nn_products p
        LEFT JOIN nn_finished_stock s ON s.product_id = p.id AND s.variant_id = ''
    ), '[]'::jsonb)
)::jsonb AS catalog;

-- name: SaveAdminProduct :one
SELECT nn_save_catalog_product(sqlc.arg(payload)::jsonb)::text;

-- name: SaveAdminCategory :exec
INSERT INTO nn_categories (id, name, image, published)
VALUES ($1, $2, $3, $4)
ON CONFLICT (id) DO UPDATE SET name = excluded.name, image = excluded.image, published = excluded.published;

-- name: DeleteAdminCategory :execrows
DELETE FROM nn_categories WHERE id = $1;
