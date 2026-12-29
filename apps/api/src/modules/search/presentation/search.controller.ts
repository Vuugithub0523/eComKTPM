import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import { RequirePermissions } from '../../../shared/auth/require-permissions.decorator';
import { InvalidSearchRequestError } from '../application/search.errors';
import type { SearchRequest } from '../application/search.ports';
import { SearchService } from '../application/search.service';

@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  async searchProducts(
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('brand') brand?: string,
    @Query('color') color?: string,
    @Query('size') size?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('inStock') inStock?: string,
    @Query('sort') sort?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    try {
      return await this.search.search({
        ...(q !== undefined ? { q } : {}),
        ...(category !== undefined ? { category } : {}),
        ...(brand !== undefined ? { brand } : {}),
        ...(color !== undefined ? { color } : {}),
        ...(size !== undefined ? { size } : {}),
        ...(minPrice !== undefined
          ? { minPrice: parsePrice(minPrice, 'minPrice') }
          : {}),
        ...(maxPrice !== undefined
          ? { maxPrice: parsePrice(maxPrice, 'maxPrice') }
          : {}),
        ...(inStock !== undefined
          ? { inStock: parseBoolean(inStock, 'inStock') }
          : {}),
        ...(sort !== undefined ? { sort: parseSort(sort) } : {}),
        ...(limit !== undefined ? { limit: parseLimit(limit) } : {}),
        ...(cursor !== undefined ? { cursor } : {}),
      } satisfies SearchRequest);
    } catch (error) {
      this.translate(error);
    }
  }

  @Post('admin/reindex')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  async requestReindex() {
    const queuedDocuments = await this.search.requestReindex();
    return {
      queuedDocuments,
    };
  }

  private translate(error: unknown): never {
    if (
      error instanceof InvalidSearchRequestError ||
      error instanceof BadRequestException
    ) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}

function parsePrice(value: string, field: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new BadRequestException(`${field} must be a non-negative number`);
  }
  return parsed;
}

function parseBoolean(value: string, field: string): boolean {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  throw new BadRequestException(`${field} must be true or false`);
}

function parseSort(value: string): NonNullable<SearchRequest['sort']> {
  if (
    value === 'relevance' ||
    value === 'price_asc' ||
    value === 'price_desc' ||
    value === 'name'
  ) {
    return value;
  }
  throw new BadRequestException('Unsupported sort order');
}

function parseLimit(value: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    throw new BadRequestException('limit must be an integer');
  }
  return parsed;
}
