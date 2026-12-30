import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthenticationGuard } from '../../../shared/auth/authentication.guard';
import { RequirePermissions } from '../../../shared/auth/require-permissions.decorator';
import type { SearchPort, SearchSort } from '../index';
import { SEARCH_PORT } from '../index';

@Controller('search')
export class SearchController {
  constructor(@Inject(SEARCH_PORT) private readonly searchPort: SearchPort) {}

  @Get()
  async search(
    @Query('q') query?: string,
    @Query('categoryId') categoryId?: string,
    @Query('brand') brand?: string,
    @Query('color') color?: string,
    @Query('size') size?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('sort') sort?: string,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    const min = readNumber(minPrice, 'minPrice');
    const max = readNumber(maxPrice, 'maxPrice');
    const pageSize = readNumber(limit, 'limit');
    if (
      pageSize !== undefined &&
      (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
    ) {
      throw new BadRequestException('limit must be an integer from 1 to 100');
    }
    if (min !== undefined && max !== undefined && min > max)
      throw new BadRequestException('minPrice cannot exceed maxPrice');
    const selectedSort = sort ?? 'UPDATED_DESC';
    if (
      !['UPDATED_DESC', 'NAME_ASC', 'PRICE_ASC', 'PRICE_DESC'].includes(
        selectedSort,
      )
    ) {
      throw new BadRequestException('sort is invalid');
    }
    try {
      return await this.searchPort.search({
        ...(query ? { query } : {}),
        ...(categoryId ? { categoryId } : {}),
        ...(brand ? { brand } : {}),
        ...(color ? { color } : {}),
        ...(size ? { size } : {}),
        ...(min !== undefined ? { minPrice: min } : {}),
        ...(max !== undefined ? { maxPrice: max } : {}),
        sort: selectedSort as SearchSort,
        ...(pageSize !== undefined ? { limit: pageSize } : {}),
        ...(cursor ? { cursor } : {}),
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('cursor'))
        throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Post('reindex')
  @UseGuards(AuthenticationGuard)
  @RequirePermissions('catalog:write')
  reindex() {
    return this.searchPort.reindex().then((indexed) => ({ indexed }));
  }
}

function readNumber(raw: string | undefined, name: string): number | undefined {
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0)
    throw new BadRequestException(`${name} must be non-negative`);
  return value;
}
