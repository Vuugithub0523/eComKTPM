import { Module } from '@nestjs/common';
import { CommandBus, CqrsModule, QueryBus } from '@nestjs/cqrs';
import { NestFactory } from '@nestjs/core';
import { AuthModule } from './shared/auth/auth.module';
import { AppConfigModule } from './shared/config/app-config.module';
import { DatabaseModule } from './shared/database/database.module';
import { LoggerModule } from './shared/logger/logger.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import {
  CreateCategoryCommand,
  CreateProductCommand,
  ListCategoriesQuery,
  ListProductsQuery,
} from './modules/catalog/application/catalog.commands';
import type { CatalogCategory } from './modules/catalog/domain/category-node';
import type { CatalogProduct } from './modules/catalog/domain/product';

@Module({
  imports: [
    AppConfigModule,
    AuthModule,
    CqrsModule,
    DatabaseModule,
    LoggerModule,
    CatalogModule,
  ],
})
class DemoCatalogSeedModule {}

type ProductSeed = Readonly<{
  name: string;
  brand: string;
  description: string;
  categorySlug: string;
  sku: string;
  variants: readonly {
    name: string;
    color: string;
    size: string;
    price: number;
  }[];
}>;

const categories = [
  { name: 'Áo thun', slug: 'ao-thun' },
  { name: 'Áo sơ mi', slug: 'ao-so-mi' },
  { name: 'Quần dài', slug: 'quan-dai' },
  { name: 'Váy & đầm', slug: 'vay-dam' },
  { name: 'Túi xách', slug: 'tui-xach' },
  { name: 'Giày sneaker', slug: 'giay-sneaker' },
] as const;

const products: readonly ProductSeed[] = [
  {
    name: 'Áo thun Essential',
    brand: 'Nét Studio',
    description: 'Phom dáng gọn gàng, dễ phối cùng những món đồ thường ngày.',
    categorySlug: 'ao-thun',
    sku: 'NET-TEE-ESSENTIAL',
    variants: [
      { name: 'Trắng / M', color: 'Trắng', size: 'M', price: 189000 },
      { name: 'Đen / L', color: 'Đen', size: 'L', price: 189000 },
    ],
  },
  {
    name: 'Áo thun Weekend',
    brand: 'Nét Studio',
    description:
      'Một lựa chọn thoải mái cho những ngày cần mặc thật nhẹ nhàng.',
    categorySlug: 'ao-thun',
    sku: 'NET-TEE-WEEKEND',
    variants: [
      { name: 'Xanh rêu / M', color: 'Xanh rêu', size: 'M', price: 219000 },
      { name: 'Kem / L', color: 'Kem', size: 'L', price: 219000 },
    ],
  },
  {
    name: 'Áo thun Boxy Form',
    brand: 'Nét Studio',
    description: 'Phom rộng vừa phải, tạo điểm nhấn bằng đường vai hạ nhẹ.',
    categorySlug: 'ao-thun',
    sku: 'NET-TEE-BOXY',
    variants: [
      { name: 'Nâu / M', color: 'Nâu', size: 'M', price: 239000 },
      { name: 'Đen / L', color: 'Đen', size: 'L', price: 239000 },
    ],
  },
  {
    name: 'Sơ mi Linen Nắng',
    brand: 'Mộc Form',
    description: 'Sơ mi tay dài với bảng màu trung tính dễ kết hợp.',
    categorySlug: 'ao-so-mi',
    sku: 'MOC-SHIRT-LINEN',
    variants: [
      { name: 'Trắng / M', color: 'Trắng', size: 'M', price: 429000 },
      { name: 'Be / L', color: 'Be', size: 'L', price: 429000 },
    ],
  },
  {
    name: 'Sơ mi Oxford Daily',
    brand: 'Mộc Form',
    description: 'Phom cổ điển, phù hợp với cả quần jeans và quần vải.',
    categorySlug: 'ao-so-mi',
    sku: 'MOC-SHIRT-OXFORD',
    variants: [
      { name: 'Xanh nhạt / M', color: 'Xanh nhạt', size: 'M', price: 389000 },
      { name: 'Trắng / L', color: 'Trắng', size: 'L', price: 389000 },
    ],
  },
  {
    name: 'Quần suông Everyday',
    brand: 'Nét Studio',
    description: 'Thiết kế ống suông, dễ mặc cùng áo thun hoặc sơ mi.',
    categorySlug: 'quan-dai',
    sku: 'NET-PANT-EVERYDAY',
    variants: [
      { name: 'Đen / M', color: 'Đen', size: 'M', price: 459000 },
      { name: 'Nâu / L', color: 'Nâu', size: 'L', price: 459000 },
    ],
  },
  {
    name: 'Quần Denim Straight',
    brand: 'Nét Studio',
    description: 'Dáng straight cổ điển, phối đồ linh hoạt quanh năm.',
    categorySlug: 'quan-dai',
    sku: 'NET-DENIM-STRAIGHT',
    variants: [
      { name: 'Xanh đậm / 30', color: 'Xanh đậm', size: '30', price: 549000 },
      { name: 'Xanh nhạt / 32', color: 'Xanh nhạt', size: '32', price: 549000 },
    ],
  },
  {
    name: 'Váy Midi Bản Mây',
    brand: 'Mộc Form',
    description: 'Dáng midi nhẹ nhàng với điểm nhấn ở phần eo.',
    categorySlug: 'vay-dam',
    sku: 'MOC-DRESS-MIDI',
    variants: [
      { name: 'Kem / S', color: 'Kem', size: 'S', price: 589000 },
      { name: 'Đen / M', color: 'Đen', size: 'M', price: 589000 },
    ],
  },
  {
    name: 'Đầm Linen Dạo Phố',
    brand: 'Mộc Form',
    description: 'Phom suông thoải mái, thiết kế tối giản để mặc nhiều dịp.',
    categorySlug: 'vay-dam',
    sku: 'MOC-DRESS-LINEN',
    variants: [
      { name: 'Olive / S', color: 'Olive', size: 'S', price: 629000 },
      { name: 'Be / M', color: 'Be', size: 'M', price: 629000 },
    ],
  },
  {
    name: 'Túi Canvas Cuối Tuần',
    brand: 'Nét Studio',
    description: 'Túi vải dáng rộng, tiện dụng cho lịch trình trong ngày.',
    categorySlug: 'tui-xach',
    sku: 'NET-BAG-CANVAS',
    variants: [
      {
        name: 'Natural / One size',
        color: 'Natural',
        size: 'One size',
        price: 259000,
      },
      {
        name: 'Olive / One size',
        color: 'Olive',
        size: 'One size',
        price: 259000,
      },
    ],
  },
  {
    name: 'Túi Đeo Chéo Mini',
    brand: 'Nét Studio',
    description: 'Kiểu dáng nhỏ gọn để mang theo những vật dụng cần thiết.',
    categorySlug: 'tui-xach',
    sku: 'NET-BAG-MINI',
    variants: [
      {
        name: 'Đen / One size',
        color: 'Đen',
        size: 'One size',
        price: 329000,
      },
      {
        name: 'Nâu / One size',
        color: 'Nâu',
        size: 'One size',
        price: 329000,
      },
    ],
  },
  {
    name: 'Sneaker Everyday',
    brand: 'Nét Studio',
    description: 'Thiết kế tối giản, dễ kết hợp với trang phục hằng ngày.',
    categorySlug: 'giay-sneaker',
    sku: 'NET-SNEAKER-EVERYDAY',
    variants: [
      { name: 'Trắng / 40', color: 'Trắng', size: '40', price: 699000 },
      { name: 'Trắng / 42', color: 'Trắng', size: '42', price: 699000 },
    ],
  },
];

async function main(): Promise<void> {
  const app = await NestFactory.createApplicationContext(
    DemoCatalogSeedModule,
    { logger: false },
  );
  try {
    const commands = app.get(CommandBus);
    const queries = app.get(QueryBus);
    const currentCategories: CatalogCategory[] = await queries.execute(
      new ListCategoriesQuery(),
    );
    const categoryIds = new Map(
      currentCategories.map((category) => [category.slug, category.id]),
    );
    for (const category of categories) {
      if (categoryIds.has(category.slug)) {
        continue;
      }
      const created: CatalogCategory = await commands.execute(
        new CreateCategoryCommand(category.name, category.slug),
      );
      categoryIds.set(category.slug, created.id);
    }

    const existingProducts: CatalogProduct[] = [];
    for (let offset = 0; ; offset += 100) {
      const page: CatalogProduct[] = await queries.execute(
        new ListProductsQuery(undefined, 100, offset),
      );
      existingProducts.push(...page);
      if (page.length < 100) {
        break;
      }
    }

    const existingSkus = new Set(
      existingProducts.flatMap((product) =>
        product.variants.map((variant) => variant.sku),
      ),
    );
    let createdCount = 0;
    let skippedCount = 0;

    for (const product of products) {
      const variants = product.variants.map((variant) => ({
        ...variant,
        sku: `${product.sku}-${skuPart(variant.size)}-${skuPart(variant.color)}`,
      }));
      if (variants.some((variant) => existingSkus.has(variant.sku))) {
        skippedCount += 1;
        continue;
      }
      const categoryId = categoryIds.get(product.categorySlug);
      if (!categoryId) {
        throw new Error(`Missing category ${product.categorySlug}`);
      }
      await commands.execute(
        new CreateProductCommand({
          name: product.name,
          brand: product.brand,
          description: product.description,
          categoryId,
          variants,
        }),
      );
      createdCount += 1;
    }

    console.log(
      `Demo catalog ready: ${categories.length} categories, ${createdCount} products created, ${skippedCount} already present.`,
    );
  } finally {
    await app.close();
  }
}

function skuPart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toUpperCase();
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Demo catalog seed failed',
  );
  process.exitCode = 1;
});
