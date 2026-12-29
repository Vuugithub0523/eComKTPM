import type { Knex } from 'knex';
import type {
  CatalogPort,
  CatalogRepository,
} from '../application/catalog.ports';
import type { CatalogCategory } from '../domain/category-node';
import type { BundleComponent } from '../domain/bundle';
import type { CatalogProduct, CatalogVariant } from '../domain/product';
import type { CatalogProductType } from '../domain/product';

const schema = 'catalog';

type ProductRow = {
  id: string;
  product_type: CatalogProductType;
  name: string;
  description: string | null;
  category_id: string;
  brand: string;
  main_image: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
};

type VariantRow = {
  id: string;
  sku: string;
  name: string;
  color: string | null;
  size: string | null;
  price: string | number;
};

export class KnexCatalogRepository
  implements CatalogRepository<Knex.Transaction>, CatalogPort
{
  constructor(private readonly knex: Knex) {}

  async getVariants(ids: string[]): Promise<
    {
      variantId: string;
      productId: string;
      sku: string;
      name: string;
      price: number;
    }[]
  > {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.knex
      .withSchema(schema)
      .table('variants')
      .join('products', 'products.id', 'variants.product_id')
      .select(
        'variants.id as variant_id',
        'variants.product_id',
        'variants.sku',
        'variants.name',
        'variants.price',
      )
      .whereIn('variants.id', ids)
      .whereNull('products.deleted_at');
    return rows.map((row) => ({
      variantId: row.variant_id as string,
      productId: row.product_id as string,
      sku: row.sku as string,
      name: row.name as string,
      price: Number(row.price),
    }));
  }

  async insertBundleComponents(
    bundleProductId: string,
    components: readonly BundleComponent[],
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('bundle_components')
      .insert(
        components.map((component) => ({
          bundle_product_id: bundleProductId,
          component_variant_id: component.variantId,
          quantity: component.quantity,
        })),
      );
  }

  async listBundleComponents(
    bundleProductId: string,
    transaction?: Knex.Transaction,
  ): Promise<BundleComponent[]> {
    const rows = await (transaction ?? this.knex)
      .withSchema(schema)
      .table('bundle_components')
      .join(
        'variants',
        'variants.id',
        'bundle_components.component_variant_id',
      )
      .select(
        'bundle_components.component_variant_id as variant_id',
        'variants.product_id',
        'bundle_components.quantity',
      )
      .where({ bundle_product_id: bundleProductId })
      .orderBy('bundle_components.component_variant_id', 'asc');
    return rows.map((row) => ({
      variantId: row.variant_id as string,
      productId: row.product_id as string,
      quantity: Number(row.quantity),
    }));
  }

  async findProduct(
    productId: string,
    transaction?: Knex.Transaction,
    forUpdate = false,
  ): Promise<CatalogProduct | null> {
    const connection = transaction ?? this.knex;
    let query = connection
      .withSchema(schema)
      .table<ProductRow>('products')
      .where({ id: productId });
    if (forUpdate && transaction) {
      query = query.forUpdate();
    }
    const row = await query.first();
    return row ? this.toProduct(row, connection) : null;
  }

  async listProducts(
    categoryId: string | undefined,
    limit: number,
    offset: number,
  ): Promise<CatalogProduct[]> {
    const query = this.knex
      .withSchema(schema)
      .table<ProductRow>('products')
      .whereNull('deleted_at')
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .limit(limit)
      .offset(offset);
    if (categoryId) {
      query.andWhere({ category_id: categoryId });
    }
    const rows = await query;
    const variants = await this.variantsFor(
      rows.map((row) => row.id),
      this.knex,
    );
    return Promise.all(
      rows.map((row) =>
        this.toProduct(row, this.knex, variants.get(row.id) ?? []),
      ),
    );
  }

  async insertProduct(
    product: CatalogProduct,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction.withSchema(schema).table('products').insert({
      id: product.id,
      product_type: product.productType,
      name: product.name,
      description: product.description,
      category_id: product.categoryId,
      brand: product.brand,
      main_image: product.mainImage,
      version: product.version,
      created_at: product.createdAt,
      updated_at: product.updatedAt,
    });
    await transaction
      .withSchema(schema)
      .table('variants')
      .insert(
        product.variants.map((variant) => this.variantRow(product.id, variant)),
      );
  }

  async updateProduct(
    product: CatalogProduct,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('products')
      .where({ id: product.id })
      .update({
        name: product.name,
        description: product.description,
        category_id: product.categoryId,
        brand: product.brand,
        main_image: product.mainImage,
        version: product.version,
        updated_at: product.updatedAt,
      });
    const variantIds = product.variants.map((variant) => variant.variantId);
    await transaction
      .withSchema(schema)
      .table('variants')
      .where({ product_id: product.id })
      .whereNotIn('id', variantIds)
      .delete();
    for (const variant of product.variants) {
      await transaction
        .withSchema(schema)
        .table('variants')
        .insert(this.variantRow(product.id, variant))
        .onConflict('id')
        .merge();
    }
  }

  async softDeleteProduct(
    product: CatalogProduct,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('products')
      .where({ id: product.id })
      .update({
        deleted_at: product.deletedAt,
        updated_at: product.updatedAt,
        version: product.version,
      });
  }

  async findCategory(
    categoryId: string,
    transaction?: Knex.Transaction,
  ): Promise<CatalogCategory | null> {
    const row = await (transaction ?? this.knex)
      .withSchema(schema)
      .table('categories')
      .select('id', 'name', 'slug', 'parent_id')
      .where({ id: categoryId })
      .first();
    return row
      ? {
          id: row.id as string,
          name: row.name as string,
          slug: row.slug as string,
          parentId: (row.parent_id as string | null) ?? null,
        }
      : null;
  }

  async listCategories(): Promise<CatalogCategory[]> {
    const rows = await this.knex
      .withSchema(schema)
      .table('categories')
      .select('id', 'name', 'slug', 'parent_id')
      .orderBy('name', 'asc');
    return rows.map((row) => ({
      id: row.id as string,
      name: row.name as string,
      slug: row.slug as string,
      parentId: (row.parent_id as string | null) ?? null,
    }));
  }

  async insertCategory(
    category: CatalogCategory,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction.withSchema(schema).table('categories').insert({
      id: category.id,
      name: category.name,
      slug: category.slug,
      parent_id: category.parentId,
    });
  }

  async updateCategory(
    category: CatalogCategory,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('categories')
      .where({ id: category.id })
      .update({
        name: category.name,
        slug: category.slug,
        parent_id: category.parentId,
      });
  }

  async deleteCategory(
    categoryId: string,
    transaction: Knex.Transaction,
  ): Promise<void> {
    await transaction
      .withSchema(schema)
      .table('categories')
      .where({ id: categoryId })
      .delete();
  }

  async categoryInUse(
    categoryId: string,
    transaction: Knex.Transaction,
  ): Promise<boolean> {
    const [products, children] = await Promise.all([
      transaction
        .withSchema(schema)
        .table('products')
        .where({ category_id: categoryId })
        .first('id'),
      transaction
        .withSchema(schema)
        .table('categories')
        .where({ parent_id: categoryId })
        .first('id'),
    ]);
    return Boolean(products || children);
  }

  private async toProduct(
    row: ProductRow,
    connection: Knex | Knex.Transaction,
    preloadedVariants?: CatalogVariant[],
  ): Promise<CatalogProduct> {
    const variants =
      preloadedVariants ??
      (await this.variantsFor([row.id], connection)).get(row.id) ??
      [];
    return {
      id: row.id,
      productType: row.product_type,
      name: row.name,
      description: row.description,
      categoryId: row.category_id,
      brand: row.brand,
      mainImage: row.main_image,
      variants,
      version: row.version,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      deletedAt: row.deleted_at ? new Date(row.deleted_at) : null,
    };
  }

  private async variantsFor(
    productIds: readonly string[],
    connection: Knex | Knex.Transaction,
  ): Promise<Map<string, CatalogVariant[]>> {
    if (productIds.length === 0) {
      return new Map();
    }
    const rows = await connection
      .withSchema(schema)
      .table('variants')
      .select('id', 'product_id', 'sku', 'name', 'color', 'size', 'price')
      .whereIn('product_id', productIds)
      .orderBy('id', 'asc');
    const result = new Map<string, CatalogVariant[]>();
    for (const row of rows as (VariantRow & { product_id: string })[]) {
      const current = result.get(row.product_id) ?? [];
      current.push({
        variantId: row.id,
        sku: row.sku,
        name: row.name,
        color: row.color,
        size: row.size,
        price: Number(row.price),
      });
      result.set(row.product_id, current);
    }
    return result;
  }

  private variantRow(productId: string, variant: CatalogVariant) {
    return {
      id: variant.variantId,
      product_id: productId,
      sku: variant.sku,
      name: variant.name,
      color: variant.color,
      size: variant.size,
      price: variant.price,
    };
  }
}
