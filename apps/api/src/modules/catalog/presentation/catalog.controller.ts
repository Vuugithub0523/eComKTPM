import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import { RequirePermissions } from '../../../shared/auth/require-permissions.decorator';
import {
  CloneProductCommand,
  CreateCategoryCommand,
  CreateBundleCommand,
  CreateProductCommand,
  DeleteCategoryCommand,
  DeleteProductCommand,
  GetBundleQuery,
  GetProductQuery,
  ListCategoriesQuery,
  ListProductsQuery,
  UpdateCategoryCommand,
  UpdateProductCommand,
} from '../application/catalog.commands';
import {
  CatalogBundleNotFoundError,
  CatalogCategoryInUseError,
  CatalogCategoryNotFoundError,
  CatalogProductNotFoundError,
} from '../application/catalog.errors';
import {
  buildCategoryTree,
  InvalidCatalogCategoryError,
} from '../domain/category-node';
import {
  InvalidCatalogBundleError,
  type BundleComponentInput,
} from '../domain/bundle';
import {
  InvalidCatalogProductError,
  type CatalogProductInput,
  type CatalogVariantInput,
} from '../domain/product';

@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get('categories')
  async listCategories() {
    const categories = await this.queries.execute(new ListCategoriesQuery());
    return buildCategoryTree(categories);
  }

  @Get('products')
  listProducts(
    @Query('categoryId') categoryId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.queries.execute(
      new ListProductsQuery(
        categoryId,
        parseInteger(limit, 50, 'limit', 1),
        parseInteger(offset, 0, 'offset'),
      ),
    );
  }

  @Get('products/:id')
  async getProduct(
    @Param('id', new ParseUUIDPipe({ version: '4' })) productId: string,
  ) {
    try {
      return await this.queries.execute(new GetProductQuery(productId));
    } catch (error) {
      this.translate(error);
    }
  }

  @Get('products/:id/bundle')
  async getBundle(
    @Param('id', new ParseUUIDPipe({ version: '4' })) productId: string,
  ) {
    try {
      return await this.queries.execute(new GetBundleQuery(productId));
    } catch (error) {
      this.translate(error);
    }
  }

  @Post('admin/categories')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async createCategory(@Body() body: unknown) {
    const input = readObject(body);
    try {
      return await this.commands.execute(
        new CreateCategoryCommand(
          readString(input, 'name'),
          readString(input, 'slug'),
          readNullableString(input, 'parentId') ?? undefined,
        ),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Patch('admin/categories/:id')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async updateCategory(
    @Param('id', new ParseUUIDPipe({ version: '4' })) categoryId: string,
    @Body() body: unknown,
  ) {
    const input = readObject(body);
    try {
      return await this.commands.execute(
        new UpdateCategoryCommand(
          categoryId,
          readOptionalString(input, 'name'),
          readOptionalString(input, 'slug'),
          readNullableString(input, 'parentId'),
        ),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Delete('admin/categories/:id')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCategory(
    @Param('id', new ParseUUIDPipe({ version: '4' })) categoryId: string,
  ): Promise<void> {
    try {
      await this.commands.execute(new DeleteCategoryCommand(categoryId));
    } catch (error) {
      this.translate(error);
    }
  }

  @Post('admin/products')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async createProduct(
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    try {
      return await this.commands.execute(
        new CreateProductCommand(parseProduct(body), correlationId),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Post('admin/products/:id/clone')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async cloneProduct(
    @Param('id', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    try {
      return await this.commands.execute(
        new CloneProductCommand(productId, correlationId),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Post('admin/bundles')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async createBundle(
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    const input = parseBundle(body);
    try {
      return await this.commands.execute(
        new CreateBundleCommand(input.product, input.components, correlationId),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Patch('admin/products/:id')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async updateProduct(
    @Param('id', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Body() body: unknown,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    try {
      return await this.commands.execute(
        new UpdateProductCommand(
          productId,
          parseProduct(body, true),
          correlationId,
        ),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  @Delete('admin/products/:id')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteProduct(
    @Param('id', new ParseUUIDPipe({ version: '4' })) productId: string,
    @Headers('x-correlation-id') correlationId?: string,
  ): Promise<void> {
    try {
      await this.commands.execute(
        new DeleteProductCommand(productId, correlationId),
      );
    } catch (error) {
      this.translate(error);
    }
  }

  private translate(error: unknown): never {
    if (
      error instanceof InvalidCatalogProductError ||
      error instanceof InvalidCatalogBundleError ||
      error instanceof InvalidCatalogCategoryError ||
      error instanceof BadRequestException
    ) {
      throw new BadRequestException(error.message);
    }
    if (
      error instanceof CatalogProductNotFoundError ||
      error instanceof CatalogBundleNotFoundError ||
      error instanceof CatalogCategoryNotFoundError
    ) {
      throw new NotFoundException(error.message);
    }
    if (
      error instanceof CatalogCategoryInUseError ||
      isUniqueViolation(error)
    ) {
      throw new ConflictException(
        error instanceof Error ? error.message : 'Catalog resource conflicts',
      );
    }
    throw error;
  }
}

function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Request body must be an object');
  }
  return value as Record<string, unknown>;
}

function readString(input: Record<string, unknown>, field: string): string {
  const value = input[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException(`${field} is required`);
  }
  return value;
}

function readOptionalString(
  input: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = input[field];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string`);
  }
  return value;
}

function readNullableString(
  input: Record<string, unknown>,
  field: string,
): string | null | undefined {
  const value = input[field];
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string or null`);
  }
  return value;
}

function parseProduct(body: unknown): CatalogProductInput;
function parseProduct(
  body: unknown,
  partial: true,
): Partial<CatalogProductInput>;
function parseProduct(
  body: unknown,
  partial = false,
): CatalogProductInput | Partial<CatalogProductInput> {
  const input = readObject(body);
  if (partial && Object.keys(input).length === 0) {
    throw new BadRequestException('At least one product field is required');
  }
  const result: {
    -readonly [Key in keyof CatalogProductInput]?: CatalogProductInput[Key];
  } = {};
  if (!partial || 'name' in input) {
    result.name = readString(input, 'name');
  }
  if ('description' in input) {
    const description = readNullableString(input, 'description');
    result.description = description === null ? '' : description;
  }
  if (!partial || 'categoryId' in input) {
    result.categoryId = readString(input, 'categoryId');
  }
  if (!partial || 'brand' in input) {
    result.brand = readString(input, 'brand');
  }
  if ('mainImage' in input) {
    const mainImage = readNullableString(input, 'mainImage');
    result.mainImage = mainImage === null ? '' : mainImage;
  }
  if (!partial || 'variants' in input) {
    if (!Array.isArray(input.variants)) {
      throw new BadRequestException('variants must be an array');
    }
    result.variants = input.variants.map(parseVariant);
  }
  return result;
}

function parseVariant(value: unknown): CatalogVariantInput {
  const input = readObject(value);
  const price = input.price;
  if (typeof price !== 'number' || !Number.isFinite(price)) {
    throw new BadRequestException('Variant price must be a finite number');
  }
  const variantId = readNullableString(input, 'variantId') ?? undefined;
  const color = readNullableString(input, 'color');
  const size = readNullableString(input, 'size');
  return {
    ...(variantId ? { variantId } : {}),
    sku: readString(input, 'sku'),
    name: readString(input, 'name'),
    ...(color !== undefined ? { color: color ?? '' } : {}),
    ...(size !== undefined ? { size: size ?? '' } : {}),
    price,
  };
}

function parseBundle(body: unknown): {
  product: CatalogProductInput;
  components: BundleComponentInput[];
} {
  const input = readObject(body);
  if (!Array.isArray(input.components)) {
    throw new BadRequestException('components must be an array');
  }
  const components = input.components.map((value) => {
    const component = readObject(value);
    const quantity = component.quantity;
    if (
      typeof quantity !== 'number' ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      throw new BadRequestException(
        'component quantity must be a positive integer',
      );
    }
    return {
      variantId: readString(component, 'variantId'),
      quantity,
    };
  });
  return {
    product: parseProduct(input.product),
    components,
  };
}

function parseInteger(
  value: string | undefined,
  fallback: number,
  field: string,
  minimum = 0,
): number {
  if (value === undefined) {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new BadRequestException(
      `${field} must be an integer greater than or equal to ${minimum}`,
    );
  }
  return parsed;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}
