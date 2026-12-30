import type { Knex } from 'knex';
import { AttributePool } from '../domain/attribute-pool';
import type { CategorySnapshot } from '../domain/category';
import { StaleProductVersionError } from '../domain/errors';
import type {
  ProductProps,
  ProductKind,
  ProductStatus,
} from '../domain/product';
import { Product as ProductAggregate } from '../domain/product';
import { Variant } from '../domain/variant';
import type {
  CategoryRepository,
  ProductPage,
  ProductRepository,
} from '../application/ports/catalog-ports';

const schema = 'catalog';
type Database = Knex | Knex.Transaction;

type ProductRow = {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  kind: ProductKind;
  status: ProductStatus;
  category_id: string;
  brand: string | null;
  version: number;
  created_at: Date | string;
  updated_at: Date | string;
};

type VariantRow = {
  id: string;
  product_id: string;
  sku: string;
  color: string | null;
  size: string | null;
  list_price: string | number;
  currency: string;
};

type ComponentRow = {
  bundle_product_id: string;
  variant_id: string;
  quantity: number;
};

function asIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function encodeCursor(updatedAt: string, id: string): string {
  return Buffer.from(JSON.stringify({ updatedAt, id }), 'utf8').toString(
    'base64url',
  );
}

function decodeCursor(
  cursor: string | null,
): { updatedAt: string; id: string } | null {
  if (!cursor) return null;
  try {
    const value = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    ) as {
      updatedAt?: unknown;
      id?: unknown;
    };
    if (typeof value.updatedAt === 'string' && typeof value.id === 'string') {
      return value as { updatedAt: string; id: string };
    }
  } catch {
    // Invalid cursors are treated as client input errors by the query layer.
  }
  throw new Error('Invalid product cursor');
}

export class KnexCatalogRepository implements ProductRepository<Knex.Transaction> {
  private readonly attributes = new AttributePool();

  constructor(private readonly knex: Knex) {}

  findById(
    id: string,
    transaction?: Knex.Transaction,
  ): Promise<ProductAggregate | null> {
    return this.load(id, transaction ?? this.knex);
  }

  async findBySlug(slug: string): Promise<ProductAggregate | null> {
    const row = await this.knex
      .withSchema(schema)
      .table<ProductRow>('products')
      .where({ slug })
      .first();
    return row ? this.load(row.id, this.knex) : null;
  }

  async findByVariantIds(
    variantIds: readonly string[],
  ): Promise<ProductAggregate[]> {
    if (variantIds.length === 0) return [];
    const rows = await this.knex
      .withSchema(schema)
      .table<VariantRow>('variants')
      .select('product_id')
      .whereIn('id', [...variantIds]);
    const productIds = [...new Set(rows.map((row) => row.product_id))];
    const products = await Promise.all(
      productIds.map((id) => this.load(id, this.knex)),
    );
    return products.filter(
      (product): product is ProductAggregate => product !== null,
    );
  }

  async skuExists(
    skus: readonly string[],
    transaction?: Knex.Transaction,
  ): Promise<boolean> {
    if (skus.length === 0) return false;
    const db = transaction ?? this.knex;
    const product = await db
      .withSchema(schema)
      .table('products')
      .whereIn('sku', [...skus])
      .first('id');
    if (product) return true;
    const variant = await db
      .withSchema(schema)
      .table('variants')
      .whereIn('sku', [...skus])
      .first('id');
    return Boolean(variant);
  }

  async insert(
    product: ProductAggregate,
    transaction: Knex.Transaction,
  ): Promise<void> {
    const props = product.snapshot;
    await transaction
      .withSchema(schema)
      .table('products')
      .insert(this.productRow(props));
    await this.writeVariants(product, transaction);
    await this.writeComponents(product, transaction);
  }

  async update(
    product: ProductAggregate,
    expectedVersion: number,
    transaction: Knex.Transaction,
  ): Promise<void> {
    const props = product.snapshot;
    const changed = await transaction
      .withSchema(schema)
      .table('products')
      .where({ id: product.id, version: expectedVersion })
      .update(this.productRow(props));
    if (changed === 0) {
      const actual = await transaction
        .withSchema(schema)
        .table<ProductRow>('products')
        .where({ id: product.id })
        .first('version');
      throw new StaleProductVersionError(
        product.id,
        expectedVersion,
        actual?.version ?? 0,
      );
    }
    await this.writeVariants(product, transaction);
    await this.writeComponents(product, transaction);
  }

  listPage(cursor: string | null, limit: number): Promise<ProductPage> {
    return this.page(cursor, limit, false);
  }

  listActivePage(cursor: string | null, limit: number): Promise<ProductPage> {
    return this.page(cursor, limit, true);
  }

  private async page(
    cursor: string | null,
    requestedLimit: number,
    activeOnly: boolean,
  ): Promise<ProductPage> {
    const limit = Math.min(Math.max(Math.trunc(requestedLimit), 1), 100);
    const parsed = decodeCursor(cursor);
    const query = this.knex
      .withSchema(schema)
      .table<ProductRow>('products')
      .select('*');
    if (activeOnly) query.where({ status: 'ACTIVE' });
    if (parsed) {
      query.andWhere((builder) =>
        builder
          .where('updated_at', '<', parsed.updatedAt)
          .orWhere((tie) =>
            tie
              .where('updated_at', parsed.updatedAt)
              .andWhere('id', '>', parsed.id),
          ),
      );
    }
    const rows = await query
      .orderBy('updated_at', 'desc')
      .orderBy('id', 'asc')
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = await Promise.all(
      pageRows.map((row) => this.load(row.id, this.knex)),
    );
    const last = pageRows.at(-1);
    return {
      items: items.filter((item): item is ProductAggregate => item !== null),
      nextCursor:
        hasMore && last ? encodeCursor(asIso(last.updated_at), last.id) : null,
    };
  }

  private async load(
    id: string,
    db: Database,
  ): Promise<ProductAggregate | null> {
    const row = await db
      .withSchema(schema)
      .table<ProductRow>('products')
      .where({ id })
      .first();
    if (!row) return null;
    const variantRows = await db
      .withSchema(schema)
      .table<VariantRow>('variants')
      .where({ product_id: id })
      .orderBy('id');
    const components = await db
      .withSchema(schema)
      .table<ComponentRow>('bundle_components')
      .select('variant_id', 'quantity')
      .where({ bundle_product_id: id })
      .orderBy('variant_id');
    const props: ProductProps = {
      id: row.id,
      version: row.version,
      sku: row.sku,
      slug: row.slug,
      name: row.name,
      description: row.description,
      kind: row.kind,
      status: row.status,
      categoryId: row.category_id,
      brand: row.brand ? this.attributes.get('brand', row.brand) : null,
      variants: variantRows.map(
        (variant) =>
          new Variant({
            id: variant.id,
            sku: variant.sku,
            color: variant.color
              ? this.attributes.get('color', variant.color)
              : null,
            size: variant.size
              ? this.attributes.get('size', variant.size)
              : null,
            listPrice: Number(variant.list_price),
            currency: variant.currency,
          }),
      ),
      components: components.map((component) => ({
        variantId: component.variant_id,
        quantity: component.quantity,
      })),
      createdAt: asIso(row.created_at),
      updatedAt: asIso(row.updated_at),
    };
    return ProductAggregate.rehydrate(props);
  }

  private productRow(props: ProductProps) {
    return {
      id: props.id,
      sku: props.sku,
      slug: props.slug,
      name: props.name,
      description: props.description,
      kind: props.kind,
      status: props.status,
      category_id: props.categoryId,
      brand: props.brand?.value ?? null,
      version: props.version,
      created_at: props.createdAt,
      updated_at: props.updatedAt,
    };
  }

  private async writeVariants(
    product: ProductAggregate,
    transaction: Knex.Transaction,
  ): Promise<void> {
    const variants = product.snapshot.variants;
    const ids = variants.map((variant) => variant.id);
    const remove = transaction
      .withSchema(schema)
      .table('variants')
      .where({ product_id: product.id });
    if (ids.length > 0) remove.whereNotIn('id', ids);
    await remove.delete();
    for (const variant of variants) {
      await transaction
        .withSchema(schema)
        .table('variants')
        .insert({
          id: variant.id,
          product_id: product.id,
          sku: variant.sku,
          color: variant.color?.value ?? null,
          size: variant.size?.value ?? null,
          list_price: variant.listPrice,
          currency: variant.currency,
        })
        .onConflict('id')
        .merge(['sku', 'color', 'size', 'list_price', 'currency']);
    }
  }

  private async writeComponents(
    product: ProductAggregate,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('bundle_components')
      .where({ bundle_product_id: product.id })
      .delete();
    if (product.snapshot.components.length > 0) {
      await transaction
        .withSchema(schema)
        .table('bundle_components')
        .insert(
          product.snapshot.components.map((component) => ({
            bundle_product_id: product.id,
            variant_id: component.variantId,
            quantity: component.quantity,
          })),
        );
    }
  }
}

export class KnexCategoryRepository implements CategoryRepository<Knex.Transaction> {
  constructor(private readonly knex: Knex) {}

  async findAll(): Promise<CategorySnapshot[]> {
    const rows = await this.knex
      .withSchema(schema)
      .table('categories')
      .select('*')
      .orderBy('sort_order')
      .orderBy('name');
    return rows.map((row) => ({
      id: row.id as string,
      parentId: row.parent_id as string | null,
      slug: row.slug as string,
      name: row.name as string,
      sortOrder: row.sort_order as number,
    }));
  }

  async findById(id: string): Promise<CategorySnapshot | null> {
    const row = await this.knex
      .withSchema(schema)
      .table('categories')
      .where({ id })
      .first();
    return row
      ? {
          id: row.id,
          parentId: row.parent_id,
          slug: row.slug,
          name: row.name,
          sortOrder: row.sort_order,
        }
      : null;
  }

  async slugExists(slug: string, exceptId?: string): Promise<boolean> {
    const query = this.knex
      .withSchema(schema)
      .table('categories')
      .where({ slug });
    if (exceptId) query.whereNot({ id: exceptId });
    return Boolean(await query.first('id'));
  }

  async insert(
    category: CategorySnapshot,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction.withSchema(schema).table('categories').insert({
      id: category.id,
      parent_id: category.parentId,
      slug: category.slug,
      name: category.name,
      sort_order: category.sortOrder,
    });
  }

  async update(
    category: CategorySnapshot,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('categories')
      .where({ id: category.id })
      .update({
        parent_id: category.parentId,
        slug: category.slug,
        name: category.name,
        sort_order: category.sortOrder,
      });
  }

  async delete(id: string, transaction: Knex.Transaction): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('categories')
      .where({ id })
      .delete();
  }

  async countProducts(categoryId: string): Promise<number> {
    const row = await this.knex
      .withSchema(schema)
      .table('products')
      .where({ category_id: categoryId })
      .count<{ count: string }[]>('* as count')
      .first();
    return Number(row?.count ?? 0);
  }

  async countChildren(categoryId: string): Promise<number> {
    const row = await this.knex
      .withSchema(schema)
      .table('categories')
      .where({ parent_id: categoryId })
      .count<{ count: string }[]>('* as count')
      .first();
    return Number(row?.count ?? 0);
  }
}
