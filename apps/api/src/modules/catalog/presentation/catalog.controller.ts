import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  Inject,
} from '@nestjs/common';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import { RequirePermissions } from '../../../shared/auth/require-permissions.decorator';
import { CategoryTree } from '../domain/category';
import {
  CatalogDomainError,
  CategoryNotFoundError,
  ProductNotFoundError,
} from '../domain/errors';
import type {
  ProductRepository,
  CategoryRepository,
} from '../application/ports/catalog-ports';
import type { ProductCommandService } from '../application/commands/product-command.service';
import type { CategoryCommandService } from '../application/commands/category-command.service';
import type {
  CloneProductInput,
  CreateProductInput,
  UpdateProductInput,
  VariantInput,
} from '../application/commands/product-inputs';
import {
  CATALOG_CATEGORY_COMMANDS,
  CATALOG_CATEGORY_REPOSITORY,
  CATALOG_PRODUCT_COMMANDS,
  CATALOG_PRODUCT_REPOSITORY,
} from '../catalog.tokens';
import { categoryView, productView } from './catalog-view';

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Request body must be an object');
  }
  return value as Record<string, unknown>;
}

function requiredString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(`${name} is required`);
  }
  return value.trim();
}

function optionalString(value: unknown, name: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string')
    throw new BadRequestException(`${name} must be a string`);
  return value;
}

function readSortOrder(value: unknown): number {
  if (value === undefined) return 0;
  if (!Number.isSafeInteger(value) || Number(value) < 0) {
    throw new BadRequestException('sortOrder must be a non-negative integer');
  }
  return Number(value);
}

function parseVariant(value: unknown): VariantInput {
  const input = object(value);
  const listPrice = input.listPrice;
  if (
    typeof listPrice !== 'number' ||
    !Number.isFinite(listPrice) ||
    listPrice < 0
  ) {
    throw new BadRequestException(
      'variant.listPrice must be a non-negative number',
    );
  }
  const currency = optionalString(input.currency, 'variant.currency');
  return {
    sku: requiredString(input.sku, 'variant.sku'),
    ...(input.color === null || input.color === undefined
      ? {}
      : { color: requiredString(input.color, 'variant.color') }),
    ...(input.size === null || input.size === undefined
      ? {}
      : { size: requiredString(input.size, 'variant.size') }),
    listPrice,
    ...(currency ? { currency } : {}),
  };
}

function parseCreateProduct(value: unknown): CreateProductInput {
  const input = object(value);
  if (!Array.isArray(input.variants) || input.variants.length === 0) {
    throw new BadRequestException('variants must be a non-empty array');
  }
  if (input.components !== undefined && !Array.isArray(input.components)) {
    throw new BadRequestException('components must be an array');
  }
  const components = (input.components ?? []).map((value) => {
    const component = object(value);
    if (
      !Number.isInteger(component.quantity) ||
      Number(component.quantity) <= 0
    ) {
      throw new BadRequestException(
        'component.quantity must be a positive integer',
      );
    }
    return {
      variantId: requiredString(component.variantId, 'component.variantId'),
      quantity: Number(component.quantity),
    };
  });
  const kind = input.kind;
  const status = input.status;
  if (kind !== undefined && kind !== 'SIMPLE' && kind !== 'BUNDLE') {
    throw new BadRequestException('kind must be SIMPLE or BUNDLE');
  }
  if (
    status !== undefined &&
    !['DRAFT', 'ACTIVE', 'ARCHIVED'].includes(String(status))
  ) {
    throw new BadRequestException('status is invalid');
  }
  return {
    sku: requiredString(input.sku, 'sku'),
    slug: requiredString(input.slug, 'slug'),
    name: requiredString(input.name, 'name'),
    description: optionalString(input.description, 'description'),
    kind: kind as CreateProductInput['kind'],
    status: status as CreateProductInput['status'],
    categoryId: requiredString(input.categoryId, 'categoryId'),
    brand: input.brand === null ? null : optionalString(input.brand, 'brand'),
    variants: input.variants.map(parseVariant),
    components,
  };
}

function parseUpdateProduct(value: unknown): UpdateProductInput {
  const input = object(value);
  if (
    !Number.isInteger(input.expectedVersion) ||
    Number(input.expectedVersion) < 1
  ) {
    throw new BadRequestException('expectedVersion must be a positive integer');
  }
  const status = input.status;
  if (
    status !== undefined &&
    !['DRAFT', 'ACTIVE', 'ARCHIVED'].includes(String(status))
  ) {
    throw new BadRequestException('status is invalid');
  }
  if (input.components !== undefined && !Array.isArray(input.components)) {
    throw new BadRequestException('components must be an array');
  }
  return {
    expectedVersion: Number(input.expectedVersion),
    ...(input.name !== undefined
      ? { name: requiredString(input.name, 'name') }
      : {}),
    ...(input.slug !== undefined
      ? { slug: requiredString(input.slug, 'slug') }
      : {}),
    ...(input.description !== undefined
      ? { description: optionalString(input.description, 'description') }
      : {}),
    ...(status !== undefined
      ? { status: status as UpdateProductInput['status'] }
      : {}),
    ...(input.categoryId !== undefined
      ? { categoryId: requiredString(input.categoryId, 'categoryId') }
      : {}),
    ...(input.brand !== undefined
      ? {
          brand:
            input.brand === null ? null : requiredString(input.brand, 'brand'),
        }
      : {}),
    ...(input.components !== undefined
      ? {
          components: input.components.map((value) => {
            const component = object(value);
            if (
              !Number.isInteger(component.quantity) ||
              Number(component.quantity) <= 0
            ) {
              throw new BadRequestException(
                'component.quantity must be a positive integer',
              );
            }
            return {
              variantId: requiredString(
                component.variantId,
                'component.variantId',
              ),
              quantity: Number(component.quantity),
            };
          }),
        }
      : {}),
  };
}

function translate(error: unknown): never {
  if (
    error instanceof ProductNotFoundError ||
    error instanceof CategoryNotFoundError
  ) {
    throw new NotFoundException(error.message);
  }
  if (error instanceof CatalogDomainError) {
    throw new ConflictException({ code: error.code, message: error.message });
  }
  const pgError = error as { code?: string };
  if (pgError?.code === '23505' || pgError?.code === '23503') {
    throw new ConflictException('Catalog value conflicts with existing data');
  }
  throw error;
}

@Controller('catalog')
export class CatalogController {
  constructor(
    @Inject(CATALOG_PRODUCT_REPOSITORY)
    private readonly products: ProductRepository,
    @Inject(CATALOG_CATEGORY_REPOSITORY)
    private readonly categories: CategoryRepository,
    @Inject(CATALOG_PRODUCT_COMMANDS)
    private readonly productCommands: ProductCommandService<unknown>,
    @Inject(CATALOG_CATEGORY_COMMANDS)
    private readonly categoryCommands: CategoryCommandService<unknown>,
  ) {}

  @Get('categories')
  async listCategories() {
    return CategoryTree.fromSnapshots(await this.categories.findAll()).toTree();
  }

  @Post('categories')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async createCategory(@Body() body: unknown) {
    const input = object(body);
    try {
      const category = await this.categoryCommands.create({
        parentId:
          input.parentId === null || input.parentId === undefined
            ? null
            : requiredString(input.parentId, 'parentId'),
        slug: requiredString(input.slug, 'slug'),
        name: requiredString(input.name, 'name'),
        sortOrder: readSortOrder(input.sortOrder),
      });
      return categoryView(category);
    } catch (error) {
      translate(error);
    }
  }

  @Patch('categories/:id')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async updateCategory(@Param('id') id: string, @Body() body: unknown) {
    const input = object(body);
    try {
      const category = await this.categoryCommands.update(id, {
        parentId:
          input.parentId === null || input.parentId === undefined
            ? null
            : requiredString(input.parentId, 'parentId'),
        slug: requiredString(input.slug, 'slug'),
        name: requiredString(input.name, 'name'),
        sortOrder: readSortOrder(input.sortOrder),
      });
      return categoryView(category);
    } catch (error) {
      translate(error);
    }
  }

  @Delete('categories/:id')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async deleteCategory(@Param('id') id: string) {
    try {
      await this.categoryCommands.delete(id);
    } catch (error) {
      translate(error);
    }
    return { deleted: true };
  }

  @Get('products')
  async listProducts(
    @Query('cursor') cursor: string | undefined,
    @Query('limit') rawLimit: string | undefined,
  ) {
    try {
      const limit = rawLimit === undefined ? 20 : Number(rawLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new BadRequestException('limit must be an integer from 1 to 100');
      }
      const page = await this.products.listActivePage(cursor ?? null, limit);
      return {
        items: page.items.map(productView),
        nextCursor: page.nextCursor,
      };
    } catch (error) {
      translate(error);
    }
  }

  @Get('products/:idOrSlug')
  async getProduct(@Param('idOrSlug') idOrSlug: string) {
    const product =
      (await this.products.findById(idOrSlug)) ??
      (await this.products.findBySlug(idOrSlug));
    if (!product || product.snapshot.status !== 'ACTIVE')
      throw new NotFoundException('Product not found');
    return productView(product);
  }

  @Post('products')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async createProduct(
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    try {
      return productView(
        await this.productCommands.create(parseCreateProduct(body), {
          correlationId,
        }),
      );
    } catch (error) {
      translate(error);
    }
  }

  @Patch('products/:id')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async updateProduct(
    @Param('id') id: string,
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    try {
      return productView(
        await this.productCommands.update(id, parseUpdateProduct(body), {
          correlationId,
        }),
      );
    } catch (error) {
      translate(error);
    }
  }

  @Delete('products/:id')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async archiveProduct(
    @Param('id') id: string,
    @Query('expectedVersion') version: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    const expectedVersion = Number(version);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
      throw new BadRequestException('expectedVersion is required');
    }
    try {
      const product = await this.productCommands.archive(id, expectedVersion, {
        correlationId,
      });
      return { archived: true, product: productView(product) };
    } catch (error) {
      translate(error);
    }
  }

  @Post('products/:id/variants')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async addVariant(
    @Param('id') id: string,
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    const input = object(body);
    if (
      !Number.isSafeInteger(input.expectedVersion) ||
      Number(input.expectedVersion) < 1
    ) {
      throw new BadRequestException(
        'expectedVersion must be a positive integer',
      );
    }
    try {
      return productView(
        await this.productCommands.addVariant(
          id,
          Number(input.expectedVersion),
          parseVariant(input.variant),
          { correlationId },
        ),
      );
    } catch (error) {
      translate(error);
    }
  }

  @Delete('products/:id/variants/:variantId')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async removeVariant(
    @Param('id') id: string,
    @Param('variantId') variantId: string,
    @Query('expectedVersion') version: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    const expectedVersion = Number(version);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1)
      throw new BadRequestException('expectedVersion is required');
    try {
      return productView(
        await this.productCommands.removeVariant(
          id,
          expectedVersion,
          variantId,
          { correlationId },
        ),
      );
    } catch (error) {
      translate(error);
    }
  }

  @Post('products/:id/clone')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async cloneProduct(
    @Param('id') id: string,
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    const input = object(body) as unknown as CloneProductInput;
    try {
      return productView(
        await this.productCommands.clone(
          id,
          {
            sku: requiredString(input.sku, 'sku'),
            slug: requiredString(input.slug, 'slug'),
            name: requiredString(input.name, 'name'),
          },
          { correlationId },
        ),
      );
    } catch (error) {
      translate(error);
    }
  }

  @Patch('products/:id/variants/:variantId/price')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async changeVariantPrice(
    @Param('id') id: string,
    @Param('variantId') variantId: string,
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    const input = object(body);
    if (
      !Number.isSafeInteger(input.expectedVersion) ||
      Number(input.expectedVersion) < 1 ||
      typeof input.listPrice !== 'number' ||
      !Number.isFinite(input.listPrice) ||
      input.listPrice < 0
    ) {
      throw new BadRequestException(
        'expectedVersion and listPrice are required',
      );
    }
    try {
      return productView(
        await this.productCommands.changePrice(
          id,
          Number(input.expectedVersion),
          variantId,
          input.listPrice,
          { correlationId },
        ),
      );
    } catch (error) {
      translate(error);
    }
  }
}
