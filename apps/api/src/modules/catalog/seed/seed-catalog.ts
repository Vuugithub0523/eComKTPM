import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import knexFactory from 'knex';
import { CategoryTree } from '../domain/category';
import { Product } from '../domain/product';
import { Variant } from '../domain/variant';
import { productEvent } from '../application/product-events';
import {
  KnexCatalogRepository,
  KnexCategoryRepository,
} from '../infrastructure/knex-catalog.repository';
import { KnexCatalogEventOutbox } from '../infrastructure/knex-catalog-event-outbox';
import { KnexCatalogUnitOfWork } from '../infrastructure/knex-catalog-unit-of-work';
import { runModuleMigrations } from '../../../shared/migrations/run-migrations';
import {
  CATALOG_SEED_CATEGORIES,
  CATALOG_SEED_ROOTS,
  CATALOG_SEED_TOTAL,
} from './catalog-seed-data';

async function readLocalEnv(): Promise<void> {
  const envPath = resolve(process.cwd(), '../../.env');
  try {
    const content = await readFile(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (
        match?.[1] &&
        match[2] !== undefined &&
        process.env[match[1]] === undefined
      ) {
        process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
      }
    }
  } catch {
    // In Docker the variables are supplied directly by Compose.
  }
}

function stableId(value: string): string {
  return `demo-${value}`;
}

async function seed(): Promise<void> {
  await readLocalEnv();
  const databaseUrl =
    process.env.DATABASE_URL ??
    `postgres://${
      process.env.POSTGRES_USER ?? 'ecom'
    }:${process.env.POSTGRES_PASSWORD ?? 'change-me-local'}@localhost:5432/${
      process.env.POSTGRES_DB ?? 'ecom'
    }`;
  const knex = knexFactory({ client: 'pg', connection: databaseUrl });
  const categories = new KnexCategoryRepository(knex);
  const products = new KnexCatalogRepository(knex);
  const unitOfWork = new KnexCatalogUnitOfWork(knex);
  const outbox = new KnexCatalogEventOutbox();
  try {
    await runModuleMigrations(knex);
    const categoryRows = [
      ...CATALOG_SEED_ROOTS.map((root, index) => ({
        id: root.id,
        parentId: null,
        slug: root.slug,
        name: root.name,
        sortOrder: index + 1,
      })),
      ...CATALOG_SEED_CATEGORIES.map((category, index) => ({
        id: category.id,
        parentId: category.parentId,
        slug: category.slug,
        name: category.name,
        sortOrder: index + 1,
      })),
    ];

    for (const category of categoryRows) {
      const existing = await categories.findById(category.id);
      if (existing) continue;
      if (await categories.slugExists(category.slug)) {
        throw new Error(
          `Category slug ${category.slug} is already used by another ID`,
        );
      }
      await unitOfWork.execute((transaction) =>
        categories.insert(category, transaction),
      );
    }

    const tree = CategoryTree.fromSnapshots(await categories.findAll());
    let inserted = 0;
    let skipped = 0;
    for (const definition of CATALOG_SEED_CATEGORIES) {
      const category = tree.find(definition.id);
      if (!category)
        throw new Error(`Seed category ${definition.id} was not created`);
      for (let index = 1; index <= definition.productCount; index += 1) {
        const sequence = String(index).padStart(4, '0');
        const slug = `demo-${definition.slug}-${sequence}`;
        const sku = `DEMO-${definition.skuPrefix}-${sequence}`;
        const existing = await products.findBySlug(slug);
        if (existing) {
          if (
            existing.snapshot.sku !== sku ||
            existing.snapshot.categoryId !== definition.id
          ) {
            throw new Error(
              `Existing seed product ${slug} has unexpected identity data`,
            );
          }
          skipped += 1;
          continue;
        }

        const productId = stableId(`product-${definition.slug}-${sequence}`);
        const variantId = stableId(`variant-${definition.slug}-${sequence}-01`);
        const product = Product.create({
          id: productId,
          sku,
          slug,
          name: `${definition.name} demo ${sequence}`,
          description:
            'Dữ liệu demo nháp; cần bổ sung giá và thông tin thật trước khi mở bán.',
          kind: 'SIMPLE',
          status: 'DRAFT',
          categoryId: definition.id,
          brand: null,
          variants: [
            new Variant({
              id: variantId,
              sku: `${sku}-V1`,
              color: null,
              size: null,
              listPrice: 0,
              currency: 'VND',
            }),
          ],
          components: [],
          now: new Date().toISOString(),
        });
        await unitOfWork.execute(async (transaction) => {
          if (await products.skuExists([sku, `${sku}-V1`], transaction)) {
            throw new Error(`Seed SKU ${sku} is already in use`);
          }
          await products.insert(product, transaction);
          await outbox.append(
            productEvent('ProductCreated', product, category.path(), {
              createId: randomUUID,
              correlationId: randomUUID(),
              occurredAt: product.snapshot.createdAt,
            }),
            transaction,
          );
        });
        inserted += 1;
      }
    }

    console.info(
      `Catalog seed complete: ${categoryRows.length} categories, ${inserted} products added, ${skipped} already present, ${CATALOG_SEED_TOTAL} target products.`,
    );
  } finally {
    await knex.destroy();
  }
}

void seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
