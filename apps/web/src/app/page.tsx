'use client';

import { useEffect, useState } from 'react';
import {
  apiFetch,
  fetchMe,
  getAccessToken,
  logout,
  type AuthUser,
} from '@/lib/auth';
import type { CatalogProduct } from '@/lib/storefront';
import { ProductArtwork } from './components/product-artwork';
import { ProductCard } from './components/product-card';
import { SiteNav } from './components/site-nav';

export default function HomePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState<string | null>(null);

  useEffect(() => {
    void apiFetch<CatalogProduct[]>('/catalog/products?limit=8')
      .then(setProducts)
      .catch((caught: unknown) =>
        setProductError(
          caught instanceof Error ? caught.message : 'Không tải được sản phẩm.',
        ),
      )
      .finally(() => setLoadingProducts(false));
  }, []);

  useEffect(() => {
    if (!getAccessToken()) {
      return;
    }
    fetchMe()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  async function handleLogout(): Promise<void> {
    await logout();
    setUser(null);
  }

  return (
    <main className="store-page">
      <SiteNav />
      <section className="home-hero">
        <div className="home-hero__copy">
          <p className="eyebrow">NÉT STUDIO — MẶC ĐIỀU HỢP MÌNH</p>
          <h1>
            Ít hơn,
            <br />
            <em>chất hơn.</em>
          </h1>
          <p className="home-hero__description">
            Những món đồ dễ sống cùng mỗi ngày. Chọn phom dáng, chất liệu và màu
            sắc theo cách của bạn.
          </p>
          <div className="hero-actions">
            <a className="button-primary" href="/catalog">
              Khám phá sản phẩm <span aria-hidden="true">&nbsp;↗</span>
            </a>
            <a className="button-secondary" href="/search">
              Tìm theo ý bạn
            </a>
          </div>
          <div className="home-hero__footer">
            <span>Thiết kế cho mỗi ngày</span>
            {user ? (
              <span>
                Xin chào, {user.email}{' '}
                <button type="button" onClick={handleLogout}>
                  Đăng xuất
                </button>
              </span>
            ) : (
              <a href="/login">Đăng nhập / Đăng ký</a>
            )}
          </div>
        </div>
        <div className="home-hero__visual">
          <span className="home-hero__visual-note">FORM STUDY / 001</span>
          <ProductArtwork index={0} />
        </div>
      </section>

      <section className="section-block" aria-labelledby="featured-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">CHỌN LỌC CHO BẠN</p>
            <h2 id="featured-title">Đang được yêu thích</h2>
          </div>
          <a className="section-heading__link" href="/catalog">
            Xem tất cả <span aria-hidden="true">↗</span>
          </a>
        </div>
        {productError ? (
          <p className="catalog-error" role="alert">
            {productError}
          </p>
        ) : loadingProducts ? (
          <div className="product-grid" aria-label="Đang tải sản phẩm">
            {Array.from({ length: 4 }, (_, index) => (
              <div className="product-skeleton" key={index} />
            ))}
          </div>
        ) : products.length > 0 ? (
          <div className="product-grid">
            {products.slice(0, 4).map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <p className="eyebrow">ĐANG CẬP NHẬT</p>
            <h2>Sản phẩm mới sẽ sớm có mặt.</h2>
            <p>Trong lúc chờ, bạn có thể khám phá danh mục hoặc tìm kiếm.</p>
            <a className="button-secondary" href="/catalog">
              Xem danh mục
            </a>
          </div>
        )}
      </section>
    </main>
  );
}
