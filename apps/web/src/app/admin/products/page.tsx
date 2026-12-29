'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ApiRequestError, apiFetch } from '@/lib/auth';
import {
  flattenCategories,
  type CatalogCategory,
  type CatalogProduct,
} from '@/lib/storefront';
import { SiteNav } from '../../components/site-nav';

export default function AdminProductsPage() {
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [bundleName, setBundleName] = useState('');
  const [bundleSku, setBundleSku] = useState('');
  const [bundleVariantIds, setBundleVariantIds] = useState('');
  const [bundlePrice, setBundlePrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function loadProducts(): Promise<void> {
    const loaded = await apiFetch<CatalogProduct[]>(
      '/catalog/products?limit=50',
    );
    setProducts(loaded);
  }

  useEffect(() => {
    void Promise.all([
      apiFetch<CatalogCategory[]>('/catalog/categories'),
      apiFetch<CatalogProduct[]>('/catalog/products?limit=50'),
    ])
      .then(([loadedCategories, loadedProducts]) => {
        setCategories(loadedCategories);
        setProducts(loadedProducts);
      })
      .catch((caught: unknown) => setError(errorMessage(caught)));
  }, []);

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/catalog/admin/products', {
        method: 'POST',
        body: JSON.stringify({
          name,
          brand,
          categoryId,
          variants: [{ sku, name: sku, price: Number(price) }],
        }),
      });
      setName('');
      setBrand('');
      setSku('');
      setPrice('');
      setMessage('Đã tạo sản phẩm.');
      await loadProducts();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function cloneProduct(productId: string) {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/catalog/admin/products/${productId}/clone`, {
        method: 'POST',
      });
      setMessage('Đã nhân bản sản phẩm.');
      await loadProducts();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function deleteProduct(productId: string) {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/catalog/admin/products/${productId}`, {
        method: 'DELETE',
      });
      setMessage('Đã xóa mềm sản phẩm.');
      await loadProducts();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function createBundle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const variantIds = bundleVariantIds
      .split(',')
      .map((variantId) => variantId.trim())
      .filter(Boolean);
    try {
      await apiFetch('/catalog/admin/bundles', {
        method: 'POST',
        body: JSON.stringify({
          product: {
            name: bundleName,
            brand,
            categoryId,
            variants: [
              { sku: bundleSku, name: bundleName, price: Number(bundlePrice) },
            ],
          },
          components: variantIds.map((variantId) => ({
            variantId,
            quantity: 1,
          })),
        }),
      });
      setBundleName('');
      setBundleSku('');
      setBundleVariantIds('');
      setBundlePrice('');
      setMessage('Đã tạo bộ sản phẩm.');
      await loadProducts();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  const categoryOptions = flattenCategories(categories);

  return (
    <main className="mx-auto max-w-6xl p-8">
      <SiteNav />
      <h1 className="text-3xl font-semibold">Quản trị sản phẩm</h1>
      {error ? (
        <p className="mt-4 text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-4 text-green-700" role="status">
          {message}
        </p>
      ) : null}
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <form className="space-y-3 rounded border p-4" onSubmit={createProduct}>
          <h2 className="text-xl font-medium">Tạo sản phẩm</h2>
          <input
            className="w-full rounded border px-3 py-2"
            placeholder="Tên"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <input
            className="w-full rounded border px-3 py-2"
            placeholder="Thương hiệu"
            required
            value={brand}
            onChange={(event) => setBrand(event.target.value)}
          />
          <CategorySelect
            value={categoryId}
            options={categoryOptions}
            onChange={setCategoryId}
          />
          <input
            className="w-full rounded border px-3 py-2"
            placeholder="SKU biến thể"
            required
            value={sku}
            onChange={(event) => setSku(event.target.value)}
          />
          <input
            className="w-full rounded border px-3 py-2"
            type="number"
            min="0"
            step="1"
            placeholder="Giá (VND)"
            required
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
          <button
            className="rounded bg-black px-4 py-2 text-white"
            type="submit"
          >
            Tạo
          </button>
        </form>

        <form className="space-y-3 rounded border p-4" onSubmit={createBundle}>
          <h2 className="text-xl font-medium">Tạo bộ sản phẩm</h2>
          <p className="text-sm text-slate-600">
            Nhập ít nhất hai variant ID có sẵn, phân tách bằng dấu phẩy.
          </p>
          <input
            className="w-full rounded border px-3 py-2"
            placeholder="Tên bộ"
            required
            value={bundleName}
            onChange={(event) => setBundleName(event.target.value)}
          />
          <CategorySelect
            value={categoryId}
            options={categoryOptions}
            onChange={setCategoryId}
          />
          <input
            className="w-full rounded border px-3 py-2"
            placeholder="SKU"
            required
            value={bundleSku}
            onChange={(event) => setBundleSku(event.target.value)}
          />
          <input
            className="w-full rounded border px-3 py-2"
            placeholder="Variant IDs, cách nhau bằng dấu phẩy"
            required
            value={bundleVariantIds}
            onChange={(event) => setBundleVariantIds(event.target.value)}
          />
          <input
            className="w-full rounded border px-3 py-2"
            type="number"
            min="0"
            step="1"
            placeholder="Giá bộ (VND)"
            required
            value={bundlePrice}
            onChange={(event) => setBundlePrice(event.target.value)}
          />
          <button
            className="rounded bg-black px-4 py-2 text-white"
            type="submit"
          >
            Tạo bộ
          </button>
        </form>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-medium">Sản phẩm hiện có</h2>
        <ul className="mt-4 space-y-3">
          {products.map((product) => (
            <li
              key={product.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded border p-4"
            >
              <div>
                <p className="font-medium">{product.name}</p>
                <p className="text-xs text-slate-600">
                  {product.id} · {product.productType}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  className="rounded border px-3 py-1"
                  type="button"
                  onClick={() => void cloneProduct(product.id)}
                >
                  Nhân bản
                </button>
                <button
                  className="rounded border px-3 py-1 text-red-700"
                  type="button"
                  onClick={() => void deleteProduct(product.id)}
                >
                  Xóa
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function CategorySelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: readonly { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <select
      className="w-full rounded border px-3 py-2"
      required
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">Chọn danh mục</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : 'Yêu cầu quản trị sản phẩm thất bại.';
}
