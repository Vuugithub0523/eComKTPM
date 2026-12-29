import type { Knex } from 'knex';
import type {
  CatalogProductProjection,
  SearchPage,
  SearchRepository,
} from '../application/search.repository';
import type { SearchFacet, SearchItem } from '../application/search.ports';
import type {
  ProductDocument,
  SearchVariant,
} from '../domain/product-document';
import type { NormalizedSearchRequest } from '../domain/search-query';
import type { CursorPage } from '../domain/cursor-page-iterator';

const schema = 'search';
const productVectorSql =
  "to_tsvector('simple', coalesce(d.name, '') || ' ' || coalesce(d.brand, '') || ' ' || coalesce(d.category, ''))";
const relevanceSql = `ts_rank(${productVectorSql}, plainto_tsquery('simple', ?))`;

type ProductRow = {
  product_id: string;
  version: number;
  name: string;
  category: string;
  brand: string;
  main_image: string | null;
  min_price: string | number;
  max_price: string | number;
  relevance?: string | number;
};

type PendingDocumentRow = {
  product_id: string;
  version: number;
  is_active: boolean;
  name: string;
  category: string;
  brand: string;
  main_image: string | null;
  min_price: string | number;
  max_price: string | number;
  colors: string[];
  sizes: string[];
  variants: SearchVariant[];
};

type FacetRow = { value: string; count: string | number };

export class PostgresSearchRepository implements SearchRepository {
  constructor(private readonly knex: Knex) {}

  async applyCatalogProduct(
    product: CatalogProductProjection,
    transaction: Knex.Transaction,
  ): Promise<void> {
    const prices = product.variants.map((variant) => variant.price);
    const colors = uniqueValues(
      product.variants.map((variant) => variant.color),
    );
    const sizes = uniqueValues(product.variants.map((variant) => variant.size));
    await transaction.raw(
      `INSERT INTO search.product_documents
         (product_id, source_version, version, indexed_version, is_active, name,
          category, brand, main_image, min_price, max_price, color_facets,
          size_facets, variants, updated_at)
       VALUES (?, ?, 1, 0, true, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, now())
       ON CONFLICT (product_id) DO UPDATE
       SET source_version = EXCLUDED.source_version,
           version = search.product_documents.version + 1,
           indexed_version = 0,
           is_active = true,
           name = EXCLUDED.name,
           category = EXCLUDED.category,
           brand = EXCLUDED.brand,
           main_image = EXCLUDED.main_image,
           min_price = EXCLUDED.min_price,
           max_price = EXCLUDED.max_price,
           color_facets = EXCLUDED.color_facets,
           size_facets = EXCLUDED.size_facets,
           variants = EXCLUDED.variants,
           updated_at = now()
       WHERE search.product_documents.source_version <= EXCLUDED.source_version`,
      [
        product.productId,
        product.version,
        product.name,
        product.category,
        product.brand,
        product.mainImage,
        Math.min(...prices),
        Math.max(...prices),
        colors,
        sizes,
        JSON.stringify(product.variants),
      ],
    );
  }

  async applyProductDeleted(
    input: { productId: string; version: number },
    transaction: Knex.Transaction,
  ): Promise<void> {
    const updated = await transaction
      .withSchema(schema)
      .table('product_documents')
      .where({ product_id: input.productId })
      .where('source_version', '<=', input.version)
      .update(
        {
          source_version: input.version,
          version: transaction.raw('version + 1'),
          indexed_version: 0,
          is_active: false,
          updated_at: new Date(),
        },
        ['product_id'],
      );
    if (updated.length === 0) {
      throw new Error(
        `Cannot apply ProductDeleted before product ${input.productId} is indexed`,
      );
    }
  }

  async applyPriceChange(
    input: {
      productId: string;
      variantId: string;
      version: number;
      newPrice: number;
    },
    transaction: Knex.Transaction,
  ): Promise<void> {
    const row = await transaction
      .withSchema(schema)
      .table('product_documents')
      .where({ product_id: input.productId })
      .forUpdate()
      .first('source_version', 'version', 'variants');
    if (!row) {
      throw new Error(
        `Cannot apply PriceChanged before product ${input.productId} is indexed`,
      );
    }
    if (Number(row.source_version) > input.version) {
      return;
    }
    const variants = parseVariants(row.variants);
    const target = variants.find(
      (variant) => variant.variantId === input.variantId,
    );
    if (!target) {
      throw new Error(
        `Variant ${input.variantId} is missing from Search projection`,
      );
    }
    const updatedVariants = variants.map((variant) =>
      variant.variantId === input.variantId
        ? { ...variant, price: input.newPrice }
        : variant,
    );
    const prices = updatedVariants.map((variant) => variant.price);
    await transaction
      .withSchema(schema)
      .table('product_documents')
      .where({ product_id: input.productId })
      .update({
        source_version: input.version,
        version: Number(row.version) + 1,
        indexed_version: 0,
        min_price: Math.min(...prices),
        max_price: Math.max(...prices),
        variants: JSON.stringify(updatedVariants),
        updated_at: new Date(),
      });
  }

  async applyInventoryUpdate(
    input: {
      variantId: string;
      version: number;
      availableQuantity: number;
    },
    transaction: Knex.Transaction,
  ): Promise<void> {
    const changed = await transaction.raw(
      `INSERT INTO search.variant_inventory
         (variant_id, version, available_quantity, updated_at)
       VALUES (?, ?, ?, now())
       ON CONFLICT (variant_id) DO UPDATE
       SET version = EXCLUDED.version,
           available_quantity = EXCLUDED.available_quantity,
           updated_at = now()
       WHERE search.variant_inventory.version < EXCLUDED.version
       RETURNING variant_id`,
      [input.variantId, input.version, input.availableQuantity],
    );
    if (changed.rows.length === 0) {
      return;
    }
    await transaction.raw(
      `UPDATE search.product_documents
       SET version = version + 1,
           indexed_version = 0,
           updated_at = now()
       WHERE variants @> ?::jsonb`,
      [JSON.stringify([{ variantId: input.variantId }])],
    );
  }

  async search(
    request: NormalizedSearchRequest,
    after: readonly (number | string)[] | undefined,
  ): Promise<SearchPage> {
    const base = this.filteredQuery(request);
    const countRow = (await base
      .clone()
      .clearSelect()
      .clearOrder()
      .count({ count: 'd.product_id' })
      .first()) as { count: string | number } | undefined;
    const [categories, brands, colors, sizes] = await Promise.all([
      this.scalarFacets(base, 'd.category'),
      this.scalarFacets(base, 'd.brand'),
      this.arrayFacets(base, 'd.color_facets'),
      this.arrayFacets(base, 'd.size_facets'),
    ]);

    let rowsQuery = base
      .clone()
      .select(
        'd.product_id',
        'd.name',
        'd.category',
        'd.brand',
        'd.main_image',
        'd.min_price',
        'd.max_price',
      )
      .select(this.knex.raw(`${relevanceSql} as relevance`, [request.q]));
    rowsQuery = this.applyCursor(rowsQuery, request, after);
    rowsQuery = this.applySort(rowsQuery, request);
    const rows = (await rowsQuery.limit(request.limit + 1)) as ProductRow[];
    const hasMore = rows.length > request.limit;
    const pageRows = hasMore ? rows.slice(0, request.limit) : rows;
    const items: SearchItem[] = pageRows.map((row) => ({
      productId: row.product_id,
      name: row.name,
      category: row.category,
      brand: row.brand,
      mainImage: row.main_image,
      minPrice: Number(row.min_price),
      maxPrice: Number(row.max_price),
    }));
    const last = pageRows.at(-1);
    return {
      items,
      total: Number(countRow?.count ?? 0),
      facets: { categories, brands, colors, sizes },
      nextAfter:
        hasMore && last
          ? [this.cursorValue(last, request.sort), last.product_id]
          : null,
    };
  }

  async getPendingDocumentsPage(
    limit: number,
    afterProductId?: string,
  ): Promise<CursorPage<ProductDocument>> {
    const rows = (await this.knex.raw(
      `SELECT d.product_id, d.version, d.is_active, d.name, d.category, d.brand,
              d.main_image, d.min_price, d.max_price,
              d.color_facets AS colors, d.size_facets AS sizes,
              COALESCE((
                SELECT jsonb_agg(
                  CASE
                    WHEN inventory.variant_id IS NULL THEN variant.value
                    ELSE variant.value || jsonb_build_object(
                      'availableQuantity', inventory.available_quantity
                    )
                  END
                )
                FROM jsonb_array_elements(d.variants) AS variant(value)
                LEFT JOIN search.variant_inventory inventory
                  ON inventory.variant_id = (variant.value->>'variantId')::uuid
              ), '[]'::jsonb) AS variants
       FROM search.product_documents d
       WHERE d.indexed_version < d.version
         AND (?::uuid IS NULL OR d.product_id > ?::uuid)
       ORDER BY d.product_id ASC
       LIMIT ?`,
      [afterProductId ?? null, afterProductId ?? null, limit + 1],
    )) as { rows: PendingDocumentRow[] };
    const hasMore = rows.rows.length > limit;
    const pageRows = rows.rows.slice(0, limit);
    const items = pageRows.map((row) => ({
      productId: row.product_id,
      version: Number(row.version),
      isActive: row.is_active,
      name: row.name,
      category: row.category,
      brand: row.brand,
      mainImage: row.main_image,
      minPrice: Number(row.min_price),
      maxPrice: Number(row.max_price),
      colors: row.colors ?? [],
      sizes: row.sizes ?? [],
      variants: parseVariants(row.variants),
    }));
    return {
      items,
      nextCursor: hasMore ? (pageRows.at(-1)?.product_id ?? null) : null,
    };
  }

  async markIndexed(productId: string, version: number): Promise<void> {
    await this.knex
      .withSchema(schema)
      .table('product_documents')
      .where({ product_id: productId, version })
      .update({ indexed_version: version });
  }

  async requestReindex(): Promise<number> {
    const rows = await this.knex
      .withSchema(schema)
      .table('product_documents')
      .update({ indexed_version: 0 }, ['product_id']);
    return rows.length;
  }

  private filteredQuery(request: NormalizedSearchRequest) {
    const query = this.knex
      .withSchema(schema)
      .table({ d: 'product_documents' });
    query.andWhere('d.is_active', true);
    if (request.q) {
      query.andWhereRaw(`${productVectorSql} @@ plainto_tsquery('simple', ?)`, [
        request.q,
      ]);
    }
    if (request.category) {
      query.andWhere('d.category', request.category);
    }
    if (request.brand) {
      query.andWhere('d.brand', request.brand);
    }
    const variantFilters: string[] = [];
    const variantBindings: (string | number)[] = [];
    if (request.color) {
      variantFilters.push("variant.value->>'color' = ?");
      variantBindings.push(request.color);
    }
    if (request.size) {
      variantFilters.push("variant.value->>'size' = ?");
      variantBindings.push(request.size);
    }
    if (request.minPrice !== undefined) {
      variantFilters.push("(variant.value->>'price')::numeric >= ?");
      variantBindings.push(request.minPrice);
    }
    if (request.maxPrice !== undefined) {
      variantFilters.push("(variant.value->>'price')::numeric <= ?");
      variantBindings.push(request.maxPrice);
    }
    if (request.inStock === true) {
      variantFilters.push(`EXISTS (
        SELECT 1 FROM search.variant_inventory inventory
        WHERE inventory.variant_id = (variant.value->>'variantId')::uuid
          AND inventory.available_quantity > 0
      )`);
    } else if (request.inStock === false) {
      variantFilters.push(`NOT EXISTS (
        SELECT 1 FROM search.variant_inventory inventory
        WHERE inventory.variant_id = (variant.value->>'variantId')::uuid
          AND inventory.available_quantity > 0
      )`);
    }
    if (variantFilters.length > 0) {
      query.andWhereRaw(
        `EXISTS (
          SELECT 1 FROM jsonb_array_elements(d.variants) AS variant(value)
          WHERE ${variantFilters.join(' AND ')}
        )`,
        variantBindings,
      );
    }
    return query;
  }

  private applyCursor(
    query: Knex.QueryBuilder,
    request: NormalizedSearchRequest,
    after: readonly (number | string)[] | undefined,
  ): Knex.QueryBuilder {
    if (!after) {
      return query;
    }
    const [value, productId] = after;
    if (
      after.length !== 2 ||
      value === undefined ||
      productId === undefined ||
      typeof productId !== 'string' ||
      (request.sort === 'name'
        ? typeof value !== 'string'
        : typeof value !== 'number' || !Number.isFinite(value))
    ) {
      throw new Error('Search cursor values do not match the selected sort');
    }
    if (request.sort === 'name') {
      query.andWhereRaw('(lower(d.name), d.product_id) > (?, ?)', [
        value,
        productId,
      ]);
    } else if (request.sort === 'price_desc') {
      query.andWhereRaw(
        '(d.min_price < ? OR (d.min_price = ? AND d.product_id > ?))',
        [value, value, productId],
      );
    } else if (request.sort === 'price_asc') {
      query.andWhereRaw(
        '(d.min_price > ? OR (d.min_price = ? AND d.product_id > ?))',
        [value, value, productId],
      );
    } else {
      query.andWhereRaw(
        `(${relevanceSql} < ? OR (${relevanceSql} = ? AND d.product_id > ?))`,
        [request.q, value, request.q, value, productId],
      );
    }
    return query;
  }

  private applySort(
    query: Knex.QueryBuilder,
    request: NormalizedSearchRequest,
  ): Knex.QueryBuilder {
    if (request.sort === 'price_asc') {
      return query.orderBy('d.min_price', 'asc').orderBy('d.product_id', 'asc');
    }
    if (request.sort === 'price_desc') {
      return query
        .orderBy('d.min_price', 'desc')
        .orderBy('d.product_id', 'asc');
    }
    if (request.sort === 'name') {
      return query
        .orderByRaw('lower(d.name) asc')
        .orderBy('d.product_id', 'asc');
    }
    return query.orderBy('relevance', 'desc').orderBy('d.product_id', 'asc');
  }

  private cursorValue(
    row: ProductRow,
    sort: NormalizedSearchRequest['sort'],
  ): number | string {
    if (sort === 'name') {
      return row.name.toLowerCase();
    }
    if (sort === 'price_asc' || sort === 'price_desc') {
      return Number(row.min_price);
    }
    return Number(row.relevance ?? 0);
  }

  private async scalarFacets(
    base: Knex.QueryBuilder,
    column: 'd.category' | 'd.brand',
  ): Promise<SearchFacet[]> {
    const rows = (await base
      .clone()
      .clearSelect()
      .clearOrder()
      .select(`${column} as value`)
      .countDistinct({ count: 'd.product_id' })
      .groupBy(column)
      .orderBy(column, 'asc')) as FacetRow[];
    return rows.map((row) => ({ value: row.value, count: Number(row.count) }));
  }

  private async arrayFacets(
    base: Knex.QueryBuilder,
    column: 'd.color_facets' | 'd.size_facets',
  ): Promise<SearchFacet[]> {
    const rows = (await base
      .clone()
      .clearSelect()
      .clearOrder()
      .joinRaw(`CROSS JOIN LATERAL unnest(${column}) AS facet(value)`)
      .select('facet.value as value')
      .countDistinct({ count: 'd.product_id' })
      .groupBy('facet.value')
      .orderBy('facet.value', 'asc')) as FacetRow[];
    return rows.map((row) => ({ value: row.value, count: Number(row.count) }));
  }
}

function uniqueValues(values: readonly (string | null)[]): string[] {
  return [
    ...new Set(values.filter((value): value is string => Boolean(value))),
  ];
}

function parseVariants(value: unknown): SearchVariant[] {
  const parsed =
    typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
  if (!Array.isArray(parsed)) {
    throw new Error('Search projection variants must be a JSON array');
  }
  return parsed.map((entry: unknown) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error('Search projection contains an invalid variant');
    }
    const variant = entry as Record<string, unknown>;
    if (
      typeof variant.variantId !== 'string' ||
      typeof variant.price !== 'number' ||
      (variant.color !== null && typeof variant.color !== 'string') ||
      (variant.size !== null && typeof variant.size !== 'string')
    ) {
      throw new Error('Search projection contains an invalid variant');
    }
    return {
      variantId: variant.variantId,
      color: variant.color,
      size: variant.size,
      price: variant.price,
      ...(typeof variant.availableQuantity === 'number'
        ? { availableQuantity: variant.availableQuantity }
        : {}),
    };
  });
}
