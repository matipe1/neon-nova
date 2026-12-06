-- name: ListMaterials :one
SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'name', name, 'brand', brand, 'type', material_type, 'color', color,
    'unit_of_measure', unit, 'unit_cost', unit_cost, 'cost_per_gram', unit_cost,
    'stock_grams', stock, 'stock_quantity', stock, 'min_stock_alert', low_stock,
    'created_at', created_at, 'updated_at', updated_at
) ORDER BY name, id), '[]'::jsonb)::jsonb
FROM nn_materials
WHERE kind = $1 AND archived_at IS NULL;

-- name: SaveMaterial :execrows
INSERT INTO nn_materials (id, kind, name, brand, material_type, color, unit, unit_cost, stock, low_stock)
VALUES (sqlc.arg(id), sqlc.arg(kind), sqlc.arg(name), sqlc.narg(brand), sqlc.narg(material_type),
        sqlc.narg(color), sqlc.arg(unit), sqlc.arg(unit_cost), sqlc.arg(stock), sqlc.arg(low_stock))
ON CONFLICT (id) DO UPDATE SET name = excluded.name, brand = excluded.brand,
    material_type = excluded.material_type, color = excluded.color,
    unit_cost = excluded.unit_cost, stock = excluded.stock, low_stock = excluded.low_stock,
    updated_at = clock_timestamp()
WHERE nn_materials.kind = excluded.kind AND nn_materials.unit = excluded.unit
  AND nn_materials.archived_at IS NULL AND nn_materials.updated_at = sqlc.narg(expected_at)::timestamptz;

-- name: AdjustMaterialStock :execrows
UPDATE nn_materials SET stock = stock + sqlc.arg(delta)::numeric, updated_at = clock_timestamp()
WHERE id = sqlc.arg(id) AND kind = sqlc.arg(kind) AND archived_at IS NULL
  AND stock + sqlc.arg(delta)::numeric >= 0 AND updated_at = sqlc.arg(expected_at)::timestamptz;

-- name: ArchiveMaterial :execrows
UPDATE nn_materials SET archived_at = coalesce(archived_at, now())
WHERE id = $1 AND kind = $2;
