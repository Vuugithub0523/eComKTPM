export class CatalogDomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidProductError extends CatalogDomainError {
  constructor(message: string) {
    super('INVALID_PRODUCT', message);
  }
}

export class InvalidCategoryError extends CatalogDomainError {
  constructor(message: string) {
    super('INVALID_CATEGORY', message);
  }
}

export class ProductNotFoundError extends CatalogDomainError {
  constructor(productId: string) {
    super('PRODUCT_NOT_FOUND', `Product ${productId} was not found`);
  }
}

export class CategoryNotFoundError extends CatalogDomainError {
  constructor(categoryId: string) {
    super('CATEGORY_NOT_FOUND', `Category ${categoryId} was not found`);
  }
}

export class DuplicateCategorySlugError extends CatalogDomainError {
  constructor(slug: string) {
    super('DUPLICATE_CATEGORY_SLUG', `Category slug ${slug} already exists`);
  }
}

export class CategoryNotEmptyError extends CatalogDomainError {
  constructor(categoryId: string) {
    super(
      'CATEGORY_NOT_EMPTY',
      `Category ${categoryId} still has children or products`,
    );
  }
}

export class DuplicateSkuError extends CatalogDomainError {
  constructor(sku: string) {
    super('DUPLICATE_SKU', `SKU ${sku} already exists`);
  }
}

export class StaleProductVersionError extends CatalogDomainError {
  constructor(productId: string, expected: number, actual: number) {
    super(
      'STALE_PRODUCT_VERSION',
      `Product ${productId} expected version ${expected} but found ${actual}`,
    );
  }
}
