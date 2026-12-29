const palettes = ['sand', 'sage', 'rose', 'sky'] as const;

export function ProductArtwork({ index = 0 }: { index?: number }) {
  const variant = Math.abs(index) % 4;

  return (
    <div
      className={`product-artwork product-artwork--${palettes[variant]}`}
      aria-hidden="true"
    >
      <span className="product-artwork__index">
        FORM / {String(variant + 1).padStart(2, '0')}
      </span>
      {variant === 0 ? <Shirt /> : null}
      {variant === 1 ? <Trousers /> : null}
      {variant === 2 ? <Dress /> : null}
      {variant === 3 ? <Bag /> : null}
      <span className="product-artwork__caption">NÉT STUDIO</span>
    </div>
  );
}

function Shirt() {
  return (
    <svg viewBox="0 0 200 180" fill="none">
      <path
        d="m75 28-25 12-18 43 23 10 8-20v75h74V73l8 20 23-10-18-43-25-12-15 17H90L75 28Z"
        fill="currentColor"
      />
      <path
        d="M90 45c2 11 18 11 20 0M100 62v67"
        stroke="rgba(255,255,255,.62)"
        strokeWidth="2"
      />
    </svg>
  );
}

function Trousers() {
  return (
    <svg viewBox="0 0 200 180" fill="none">
      <path
        d="M67 28h66l-8 116-25 4-5-70-5 70-25-4-8-116Z"
        fill="currentColor"
      />
      <path
        d="M67 48h66M100 48v30m-25 53 20 2m10-2 20-2"
        stroke="rgba(255,255,255,.62)"
        strokeWidth="2"
      />
    </svg>
  );
}

function Dress() {
  return (
    <svg viewBox="0 0 200 180" fill="none">
      <path
        d="m82 27-9 12-17 8 18 28-17 67h86l-17-67 18-28-17-8-9-12-18 14-18-14Z"
        fill="currentColor"
      />
      <path
        d="M82 28c1 13 35 13 36 0M78 77h44m-37 14h30"
        stroke="rgba(255,255,255,.62)"
        strokeWidth="2"
      />
    </svg>
  );
}

function Bag() {
  return (
    <svg viewBox="0 0 200 180" fill="none">
      <path d="M58 67h84l9 76H49l9-76Z" fill="currentColor" />
      <path
        d="M77 72V53a23 23 0 0 1 46 0v19m-46 0V53a23 23 0 0 1 46 0v19"
        stroke="currentColor"
        strokeWidth="8"
      />
      <path d="M72 91h56" stroke="rgba(255,255,255,.62)" strokeWidth="2" />
    </svg>
  );
}
