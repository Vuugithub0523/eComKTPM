'use client';

import { useState, type FormEvent } from 'react';
import { apiFetch } from '@/lib/auth';
import type { SearchResult } from '@/lib/storefront';
import { ProductCard } from '../components/product-card';
import { SiteNav } from '../components/site-nav';

export default function SearchPage() {
  const [term, setTerm] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function search(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setCursor(null);
    setResult(null);
    await loadPage(undefined, false);
  }

  async function loadPage(
    nextCursor: string | undefined,
    append: boolean,
  ): Promise<void> {
    setError(null);
    setLoading(true);
    const query = new URLSearchParams({ q: term, limit: '20' });
    if (nextCursor) {
      query.set('cursor', nextCursor);
    }
    try {
      const page = await apiFetch<SearchResult>(`/search?${query}`);
      setResult((previous) =>
        append && previous
          ? { ...page, items: [...previous.items, ...page.items] }
          : page,
      );
      setCursor(page.nextCursor);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Tìm kiếm thất bại.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="store-page">
      <SiteNav />
      <p className="eyebrow">NÉT STUDIO / SEARCH</p>
      <h1 className="catalog-title">Tìm món đồ của bạn.</h1>
      <form className="search-form" onSubmit={search}>
        <label className="sr-only" htmlFor="search-term">
          Từ khóa
        </label>
        <input
          id="search-term"
          className="field-control"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Nhập tên, thương hiệu hoặc danh mục"
        />
        <button className="button-primary" disabled={loading} type="submit">
          Tìm
        </button>
      </form>
      {error ? (
        <p className="catalog-error" role="alert">
          {error}
        </p>
      ) : null}
      {result ? (
        <>
          <div className="catalog-toolbar">
            <span>
              <strong>{result.total}</strong> kết quả
            </span>
            <span>Tìm theo tên, thương hiệu hoặc danh mục</span>
          </div>
          <div className="search-result-layout">
            <section className="product-grid" aria-label="Kết quả tìm kiếm">
              {result.items.map((item, index) => (
                <ProductCard
                  key={item.productId}
                  index={index}
                  product={{
                    id: item.productId,
                    name: item.name,
                    brand: item.brand,
                    mainImage: item.mainImage,
                    minPrice: item.minPrice,
                    maxPrice: item.maxPrice,
                  }}
                />
              ))}
              {result.items.length === 0 ? (
                <p className="empty-state" role="status">
                  Không tìm thấy sản phẩm phù hợp.
                </p>
              ) : null}
            </section>
            <aside className="space-y-4 text-sm">
              <Facet title="Thương hiệu" values={result.facets.brands} />
              <Facet title="Màu sắc" values={result.facets.colors} />
              <Facet title="Kích cỡ" values={result.facets.sizes} />
            </aside>
          </div>
          {cursor ? (
            <button
              className="mt-6 rounded border px-4 py-2 disabled:opacity-50"
              disabled={loading}
              type="button"
              onClick={() => void loadPage(cursor, true)}
            >
              {loading ? 'Đang tải...' : 'Tải thêm'}
            </button>
          ) : null}
        </>
      ) : (
        <p className="catalog-intro__copy">
          Nhập tên sản phẩm, thương hiệu hoặc danh mục để bắt đầu.
        </p>
      )}
    </main>
  );
}

function Facet({
  title,
  values,
}: {
  title: string;
  values: readonly { value: string; count: number }[];
}) {
  return (
    <section>
      <h2 className="font-medium">{title}</h2>
      <ul className="mt-1">
        {values.slice(0, 8).map((facet) => (
          <li key={facet.value}>
            {facet.value} ({facet.count})
          </li>
        ))}
      </ul>
    </section>
  );
}
