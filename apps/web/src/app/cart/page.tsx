'use client';

import { useEffect, useState } from 'react';
import { ApiRequestError, getAccessToken } from '@/lib/auth';
import {
  getCart,
  getStoredGuestCartId,
  mergeGuestCartAfterLogin,
  removeCartItem,
  setCartItemQuantity,
  type CartSnapshot,
} from '@/lib/storefront';
import { SiteNav } from '../components/site-nav';

export default function CartPage() {
  const [cart, setCart] = useState<CartSnapshot | null>(null);
  const [hasGuestCart, setHasGuestCart] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyVariant, setBusyVariant] = useState<string | null>(null);

  async function reload(): Promise<void> {
    setError(null);
    try {
      setCart(await getCart());
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  useEffect(() => {
    setHasGuestCart(Boolean(getStoredGuestCartId()));
    const mergeError = window.sessionStorage.getItem('ecom.cart.mergeError');
    if (mergeError) {
      setError(mergeError);
      window.sessionStorage.removeItem('ecom.cart.mergeError');
    }
    void reload();
  }, []);

  async function updateQuantity(variantId: string, quantity: number) {
    setBusyVariant(variantId);
    setError(null);
    try {
      setCart(await setCartItemQuantity(variantId, quantity));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyVariant(null);
    }
  }

  async function removeItem(variantId: string) {
    setBusyVariant(variantId);
    setError(null);
    try {
      setCart(await removeCartItem(variantId));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyVariant(null);
    }
  }

  async function mergeGuestCart() {
    setError(null);
    setMessage(null);
    try {
      await mergeGuestCartAfterLogin();
      setHasGuestCart(false);
      setMessage('Đã gộp giỏ hàng khách vào tài khoản.');
      await reload();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <main className="mx-auto max-w-4xl p-8">
      <SiteNav />
      <h1 className="text-3xl font-semibold">Giỏ hàng</h1>
      <p className="mt-2 text-sm text-slate-600">
        Giỏ hàng chỉ lưu biến thể và số lượng; giá được lấy từ Catalog/Pricing
        khi báo giá.
      </p>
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
      {hasGuestCart && getAccessToken() ? (
        <button
          className="mt-4 rounded border px-4 py-2"
          type="button"
          onClick={() => void mergeGuestCart()}
        >
          Thử gộp lại giỏ khách
        </button>
      ) : null}
      {!cart && !error ? <p className="mt-6">Đang tải giỏ hàng...</p> : null}
      {cart ? (
        <section className="mt-6 space-y-3" aria-label="Các mặt hàng">
          {cart.items.map((item) => (
            <article
              key={item.variantId}
              className="flex flex-wrap items-center justify-between gap-3 rounded border p-4"
            >
              <div>
                <p className="font-medium">Biến thể {item.variantId}</p>
                <p className="text-sm text-slate-600">
                  Số lượng: {item.quantity}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  className="rounded border px-3 py-1"
                  disabled={
                    busyVariant === item.variantId || item.quantity <= 1
                  }
                  type="button"
                  onClick={() =>
                    void updateQuantity(item.variantId, item.quantity - 1)
                  }
                  aria-label={`Giảm số lượng ${item.variantId}`}
                >
                  −
                </button>
                <button
                  className="rounded border px-3 py-1"
                  disabled={busyVariant === item.variantId}
                  type="button"
                  onClick={() =>
                    void updateQuantity(item.variantId, item.quantity + 1)
                  }
                  aria-label={`Tăng số lượng ${item.variantId}`}
                >
                  +
                </button>
                <button
                  className="rounded border px-3 py-1 text-red-700"
                  disabled={busyVariant === item.variantId}
                  type="button"
                  onClick={() => void removeItem(item.variantId)}
                >
                  Xóa
                </button>
              </div>
            </article>
          ))}
          {cart.items.length === 0 ? (
            <p role="status">Giỏ hàng đang trống.</p>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : 'Thao tác với giỏ hàng thất bại.';
}
