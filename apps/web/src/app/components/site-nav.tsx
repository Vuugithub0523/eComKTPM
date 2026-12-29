'use client';

import { usePathname } from 'next/navigation';

const links = [
  { href: '/catalog', label: 'Sản phẩm' },
  { href: '/search', label: 'Tìm kiếm' },
  { href: '/cart', label: 'Giỏ hàng' },
  { href: '/admin/products', label: 'Quản trị' },
  { href: '/admin/vouchers', label: 'Voucher' },
];

export function SiteNav() {
  const pathname = usePathname();

  return (
    <header className="site-header">
      <a className="site-brand" href="/" aria-label="Nét Studio — Trang chủ">
        <span className="site-brand__mark">NÉT</span>
        <span className="site-brand__caption">STUDIO / EVERYDAY WEAR</span>
      </a>
      <nav className="site-nav" aria-label="Điều hướng">
        {links.map((link) => {
          const active =
            pathname === link.href ||
            (link.href !== '/catalog' &&
              pathname.startsWith(`${link.href}/`)) ||
            (link.href === '/catalog' && pathname.startsWith('/catalog/'));
          return (
            <a
              className={`site-nav__link${active ? ' is-active' : ''}`}
              href={link.href}
              key={link.href}
              aria-current={active ? 'page' : undefined}
            >
              {link.label}
            </a>
          );
        })}
      </nav>
      <a className="site-header__account" href="/login">
        Tài khoản <span aria-hidden="true">↗</span>
      </a>
    </header>
  );
}
