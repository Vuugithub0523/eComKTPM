'use client';

import { useEffect, useState } from 'react';

export default function HomePage() {
  const [apiStatus, setApiStatus] = useState('Đang kiểm tra API...');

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

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-3xl font-semibold">eCom KTPM</h1>
      <p className="mt-4">Khung hệ thống thương mại điện tử.</p>
      <p className="mt-2" role="status">
        {apiStatus}
      </p>
      <a className="mt-6 inline-block underline" href="/login">
        Đăng nhập
      </a>
    </main>
  );
}
