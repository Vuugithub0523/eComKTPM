import { apiFetch, getAccessToken } from './auth';

export type CatalogVariant = Readonly<{
  variantId: string;
  sku: string;
  name: string;
  color: string | null;
  size: string | null;
  price: number;
}>;

export type CatalogProduct = Readonly<{
  id: string;
  productType: 'PRODUCT' | 'BUNDLE';
  name: string;
  description: string | null;
  categoryId: string;
  brand: string;
  mainImage: string | null;
  variants: readonly CatalogVariant[];
}>;

export type CatalogCategory = Readonly<{
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  children: readonly CatalogCategory[];
}>;

export type SearchResult = Readonly<{
  items: readonly Readonly<{
    productId: string;
    name: string;
    category: string;
    brand: string;
    mainImage: string | null;
    minPrice: number;
    maxPrice: number;
  }>[];
  total: number;
  facets: Readonly<{
    categories: readonly { value: string; count: number }[];
    brands: readonly { value: string; count: number }[];
    colors: readonly { value: string; count: number }[];
    sizes: readonly { value: string; count: number }[];
  }>;
  nextCursor: string | null;
}>;

export type CartSnapshot = Readonly<{
  owner: { type: 'user' | 'guest'; id: string };
  items: readonly { variantId: string; quantity: number }[];
  updatedAt: string | null;
}>;

export type VoucherRule = Readonly<{
  code: string;
  type: 'SHIPPING' | 'ORDER_DISCOUNT';
  valueType: 'PERCENT' | 'FIXED';
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  active: boolean;
  validFrom: string | null;
  validUntil: string | null;
}>;

const GUEST_CART_ID_KEY = 'ecom.cart.guestId';

export function getGuestCartId(): string {
  if (typeof window === 'undefined') {
    throw new Error('Guest cart is only available in the browser');
  }
  const existing = window.localStorage.getItem(GUEST_CART_ID_KEY);
  if (existing) {
    return existing;
  }
  const guestId = window.crypto.randomUUID();
  window.localStorage.setItem(GUEST_CART_ID_KEY, guestId);
  return guestId;
}

export function getStoredGuestCartId(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.localStorage.getItem(GUEST_CART_ID_KEY);
}

export async function mergeGuestCartAfterLogin(): Promise<void> {
  const guestId = getStoredGuestCartId();
  if (!guestId) {
    return;
  }
  await apiFetch('/cart/merge', {
    method: 'POST',
    body: JSON.stringify({ guestId }),
  });
  window.localStorage.removeItem(GUEST_CART_ID_KEY);
}

export function flattenCategories(
  categories: readonly CatalogCategory[],
  depth = 0,
): { id: string; label: string }[] {
  return categories.flatMap((category) => [
    { id: category.id, label: `${'— '.repeat(depth)}${category.name}` },
    ...flattenCategories(category.children, depth + 1),
  ]);
}

export async function getCart(): Promise<CartSnapshot> {
  if (getAccessToken()) {
    return apiFetch<CartSnapshot>('/cart');
  }
  return apiFetch<CartSnapshot>(`/cart/guest/${getGuestCartId()}`);
}

export async function addCartItem(
  variantId: string,
  quantity: number,
): Promise<CartSnapshot> {
  const guestId = getAccessToken() ? undefined : getGuestCartId();
  const path = guestId ? `/cart/guest/${guestId}/items` : '/cart/items';
  return apiFetch<CartSnapshot>(path, {
    method: 'POST',
    body: JSON.stringify({ variantId, quantity }),
  });
}

export async function setCartItemQuantity(
  variantId: string,
  quantity: number,
): Promise<CartSnapshot> {
  const guestId = getAccessToken() ? undefined : getGuestCartId();
  const path = guestId
    ? `/cart/guest/${guestId}/items/${variantId}`
    : `/cart/items/${variantId}`;
  return apiFetch<CartSnapshot>(path, {
    method: 'PUT',
    body: JSON.stringify({ quantity }),
  });
}

export async function removeCartItem(variantId: string): Promise<CartSnapshot> {
  const guestId = getAccessToken() ? undefined : getGuestCartId();
  const path = guestId
    ? `/cart/guest/${guestId}/items/${variantId}`
    : `/cart/items/${variantId}`;
  return apiFetch<CartSnapshot>(path, { method: 'DELETE' });
}

export function formatVnd(value: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
}
