import { formatVnd, type CatalogProduct } from '@/lib/storefront';
import { ProductArtwork } from './product-artwork';

type ProductCardData = Readonly<{
  id: string;
  name: string;
  brand: string;
  productType?: CatalogProduct['productType'];
  mainImage?: string | null;
  variants?: readonly { price: number }[];
  minPrice?: number;
  maxPrice?: number;
}>;

export function ProductCard({
  product,
  index = 0,
}: {
  product: ProductCardData;
  index?: number;
}) {
  const variantPrices = product.variants?.map((variant) => variant.price);
  const minPrice =
    product.minPrice ??
    (variantPrices?.length ? Math.min(...variantPrices) : undefined);
  const maxPrice =
    product.maxPrice ??
    (variantPrices?.length ? Math.max(...variantPrices) : undefined);

  return (
    <article className="product-card">
      <a
        className="product-card__media"
        href={`/catalog/${product.id}`}
        aria-label={`Xem ${product.name}`}
      >
        {product.mainImage ? (
          <img
            className="product-card__image"
            src={product.mainImage}
            alt={product.name}
            loading="lazy"
          />
        ) : (
          <ProductArtwork index={index} />
        )}
        {product.productType === 'BUNDLE' ? (
          <span className="product-card__badge">Bộ sản phẩm</span>
        ) : null}
        <span className="product-card__arrow" aria-hidden="true">
          ↗
        </span>
      </a>
      <div className="product-card__body">
        <p className="product-card__brand">{product.brand}</p>
        <h3 className="product-card__name">
          <a href={`/catalog/${product.id}`}>{product.name}</a>
        </h3>
        <div className="product-card__meta">
          <p className="product-card__price">
            {minPrice === undefined
              ? 'Liên hệ'
              : formatVnd(minPrice) +
                (maxPrice !== undefined && maxPrice !== minPrice
                  ? ` – ${formatVnd(maxPrice)}`
                  : '')}
          </p>
          {variantPrices?.length ? (
            <span>{variantPrices.length} phiên bản</span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
