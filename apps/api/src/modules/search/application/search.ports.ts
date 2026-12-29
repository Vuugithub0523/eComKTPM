export type SearchRequest = Readonly<{
  q?: string;
  category?: string;
  brand?: string;
  color?: string;
  size?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'name';
  limit?: number;
  cursor?: string;
}>;

export type SearchFacet = Readonly<{
  value: string;
  count: number;
}>;

export type SearchItem = Readonly<{
  productId: string;
  name: string;
  category: string;
  brand: string;
  mainImage: string | null;
  minPrice: number;
  maxPrice: number;
}>;

export type SearchResult = Readonly<{
  items: readonly SearchItem[];
  total: number;
  facets: Readonly<{
    categories: readonly SearchFacet[];
    brands: readonly SearchFacet[];
    colors: readonly SearchFacet[];
    sizes: readonly SearchFacet[];
  }>;
  nextCursor: string | null;
}>;

export interface SearchPort {
  search(input: SearchRequest): Promise<SearchResult>;
  iterate(input: SearchRequest): AsyncIterable<SearchItem>;
}
