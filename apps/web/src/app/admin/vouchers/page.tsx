'use client';

import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/auth';
import { formatVnd, type VoucherRule } from '@/lib/storefront';
import { SiteNav } from '../../components/site-nav';

export default function AdminVouchersPage() {
  const [vouchers, setVouchers] = useState<VoucherRule[]>([]);
  const [code, setCode] = useState('');
  const [type, setType] = useState<VoucherRule['type']>('ORDER_DISCOUNT');
  const [valueType, setValueType] =
    useState<VoucherRule['valueType']>('PERCENT');
  const [value, setValue] = useState('');
  const [minSubtotal, setMinSubtotal] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function loadVouchers(): Promise<void> {
    setVouchers(await apiFetch<VoucherRule[]>('/pricing/admin/vouchers'));
  }

  useEffect(() => {
    void loadVouchers().catch((caught: unknown) =>
      setError(errorMessage(caught)),
    );
  }, []);

  async function createVoucher(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/pricing/admin/vouchers', {
        method: 'POST',
        body: JSON.stringify({
          code,
          type,
          valueType,
          value: Number(value),
          minSubtotal: Number(minSubtotal),
          active: true,
        }),
      });
      setCode('');
      setValue('');
      setMessage('Đã tạo voucher.');
      await loadVouchers();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  return (
    <main className="mx-auto max-w-5xl p-8">
      <SiteNav />
      <h1 className="text-3xl font-semibold">Quản trị voucher</h1>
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
      <form
        className="mt-6 grid gap-3 rounded border p-4 sm:grid-cols-2"
        onSubmit={createVoucher}
      >
        <h2 className="text-xl font-medium sm:col-span-2">Tạo voucher</h2>
        <input
          className="rounded border px-3 py-2"
          placeholder="Mã"
          required
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
        />
        <select
          className="rounded border px-3 py-2"
          value={type}
          onChange={(event) =>
            setType(event.target.value as VoucherRule['type'])
          }
        >
          <option value="ORDER_DISCOUNT">Giảm đơn hàng</option>
          <option value="SHIPPING">Giảm phí ship</option>
        </select>
        <select
          className="rounded border px-3 py-2"
          value={valueType}
          onChange={(event) =>
            setValueType(event.target.value as VoucherRule['valueType'])
          }
        >
          <option value="PERCENT">Phần trăm</option>
          <option value="FIXED">Số tiền cố định</option>
        </select>
        <input
          className="rounded border px-3 py-2"
          type="number"
          min="0.01"
          step="0.01"
          placeholder={
            valueType === 'PERCENT' ? 'Phần trăm giảm' : 'Số tiền giảm'
          }
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <input
          className="rounded border px-3 py-2"
          type="number"
          min="0"
          step="1"
          placeholder="Đơn tối thiểu (VND)"
          required
          value={minSubtotal}
          onChange={(event) => setMinSubtotal(event.target.value)}
        />
        <button
          className="rounded bg-black px-4 py-2 text-white sm:col-span-2"
          type="submit"
        >
          Tạo voucher
        </button>
      </form>
      <section className="mt-10">
        <h2 className="text-xl font-medium">Voucher hiện có</h2>
        <ul className="mt-4 space-y-3">
          {vouchers.map((voucher) => (
            <li key={voucher.code} className="rounded border p-4">
              <p className="font-medium">{voucher.code}</p>
              <p className="text-sm">
                {voucher.type} ·{' '}
                {voucher.valueType === 'PERCENT'
                  ? `${voucher.value}%`
                  : formatVnd(voucher.value)}
              </p>
              <p className="text-xs text-slate-600">
                Tối thiểu {formatVnd(voucher.minSubtotal)} ·{' '}
                {voucher.active ? 'Đang bật' : 'Đã tắt'}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Yêu cầu quản trị voucher thất bại.';
}
