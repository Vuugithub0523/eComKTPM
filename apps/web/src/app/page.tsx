'use client';

import { useEffect, useState } from 'react';
import { fetchMe, getAccessToken, logout, type AuthUser } from '@/lib/auth';

export default function HomePage() {
  const [apiStatus, setApiStatus] = useState('Đang kiểm tra API...');
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const baseUrl =
      process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001';
    fetch(`${baseUrl}/health`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`API health returned ${response.status}`);
        }
        return response.json() as Promise<{ status: string }>;
      })
      .then((health) => setApiStatus(`API: ${health.status}`))
      .catch(() => setApiStatus('Không thể kết nối API'));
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
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-3xl font-semibold">eCom KTPM</h1>
      <p className="mt-4">Khung hệ thống thương mại điện tử.</p>
      <p className="mt-2" role="status">
        {apiStatus}
      </p>
      {user ? (
        <div className="mt-6 flex items-center gap-4">
          <span>
            Xin chào <strong>{user.email}</strong>
          </span>
          <button
            className="rounded border px-3 py-1 text-sm"
            type="button"
            onClick={handleLogout}
          >
            Đăng xuất
          </button>
        </div>
      ) : (
        <div className="mt-6 flex gap-4">
          <a className="inline-block underline" href="/login">
            Đăng nhập
          </a>
          <a className="inline-block underline" href="/register">
            Đăng ký
          </a>
        </div>
      )}
    </main>
  );
}
