'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/auth';
import {
  flattenCategories,
  type CatalogCategory,
  type CatalogProduct,
} from '@/lib/storefront';
import { ProductCard } from '../components/product-card';
import { SiteNav } from '../components/site-nav';

export default function CatalogPage() {
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categoryId, setCategoryId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiFetch<CatalogCategory[]>('/catalog/categories')
      .then(setCategories)
      .catch((caught: unknown) => setError(errorMessage(caught)));
  }, []);

  useEffect(() => {
    const query = new URLSearchParams({ limit: '50' });
    if (categoryId) {
      query.set('categoryId', categoryId);
    }
    setLoading(true);
    setError(null);
    void apiFetch<CatalogProduct[]>(`/catalog/products?${query}`)
      .then(setProducts)
      .catch((caught: unknown) => setError(errorMessage(caught)))
      .finally(() => setLoading(false));
  }, [categoryId]);

  const flatCategories = flattenCategories(categories);

  return (
    <main className="store-page">
      <SiteNav />
      <section className="catalog-intro">
        <div>
          <p className="eyebrow">NÉT STUDIO / CATALOG</p>
          <h1 className="catalog-title">Mặc theo cách của bạn.</h1>
          <p className="catalog-intro__copy">
            Khám phá những thiết kế dễ phối, dễ mặc và dành cho nhịp sống mỗi
            ngày.
          </p>
        </div>
        <div className="catalog-filter">
          <label htmlFor="category-filter">Lọc danh mục</label>
          <select
            id="category-filter"
            className="field-control"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Tất cả danh mục</option>
            {flatCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </div>
      </section>
      {error ? (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="catalog-toolbar">
        <span>
          <strong>{products.length}</strong> sản phẩm
        </span>
        <span>Giá hiển thị theo biến thể có giá thấp nhất</span>
      </div>
      {loading ? (
        <div className="product-grid" aria-label="Đang tải sản phẩm">
          {Array.from({ length: 8 }, (_, index) => (
            <div className="product-skeleton" key={index} />
          ))}
        </div>
      ) : products.length > 0 ? (
        <section className="product-grid" aria-label="Sản phẩm">
          {products.map((product, index) => (
            <ProductCard key={product.id} product={product} index={index} />
          ))}
        </section>
      ) : !error ? (
        <section className="empty-state" aria-label="Chưa có sản phẩm">
          <p className="eyebrow">DANH MỤC ĐANG ĐƯỢC CẬP NHẬT</p>
          <h2>Chưa có sản phẩm ở đây.</h2>
          <p>
            Thử chọn danh mục khác hoặc quay lại sau để xem những thiết kế mới.
          </p>
          <a className="button-secondary" href="/search">
            Tìm kiếm sản phẩm
          </a>
        </section>
      ) : null}
    </main>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Không tải được danh mục.';
}
