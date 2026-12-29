'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiFetch } from '@/lib/auth';
import { addCartItem, formatVnd, type CatalogProduct } from '@/lib/storefront';
import { ProductArtwork } from '../../components/product-artwork';
import { SiteNav } from '../../components/site-nav';

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [variantId, setVariantId] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<CatalogProduct>(`/catalog/products/${id}`)
      .then((loaded) => {
        setProduct(loaded);
        setVariantId(loaded.variants[0]?.variantId ?? '');
      })
      .catch((caught: unknown) => setError(errorMessage(caught)));
  }, [id]);

  async function handleAddToCart(): Promise<void> {
    if (!variantId) {
      setError('Sản phẩm chưa có biến thể để thêm vào giỏ.');
      return;
    }
    setError(null);
    try {
      await addCartItem(variantId, 1);
      setMessage('Đã thêm sản phẩm vào giỏ hàng.');
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <main className="store-page">
      <SiteNav />
      <a className="section-heading__link" href="/catalog">
        ← Quay lại danh mục
      </a>
      {error ? (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      ) : null}
      {!product && !error ? <p role="status">Đang tải sản phẩm...</p> : null}
      {product ? (
        <article className="detail-layout">
          <div className="detail-layout__art">
            {product.mainImage ? (
              <img
                className="detail-layout__image"
                src={product.mainImage}
                alt={product.name}
              />
            ) : (
              <ProductArtwork
                index={Array.from(product.id).reduce(
                  (sum, character) => sum + character.charCodeAt(0),
                  0,
                )}
              />
            )}
          </div>
          <div className="detail-layout__copy">
            <p className="eyebrow">{product.brand}</p>
            <h1 className="detail-title">{product.name}</h1>
            {product.variants.length ? (
              <p className="detail-price">
                {formatVnd(
                  Math.min(...product.variants.map((variant) => variant.price)),
                )}
              </p>
            ) : null}
            {product.description ? (
              <p className="detail-description">{product.description}</p>
            ) : null}
            <label className="detail-option">
              <span>Chọn màu / kích cỡ</span>
              <select
                value={variantId}
                onChange={(event) => setVariantId(event.target.value)}
              >
                {product.variants.map((variant) => (
                  <option key={variant.variantId} value={variant.variantId}>
                    {variant.name}
                    {variant.color ? ` · ${variant.color}` : ''}
                    {variant.size ? ` · ${variant.size}` : ''} —{' '}
                    {formatVnd(variant.price)}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="button-primary detail-add"
              type="button"
              disabled={!variantId}
              onClick={() => void handleAddToCart()}
            >
              Thêm vào giỏ
            </button>
            {message ? (
              <p className="catalog-toolbar" role="status">
                {message}
              </p>
            ) : null}
          </div>
        </article>
      ) : null}
    </main>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Không tải được sản phẩm.';
}
