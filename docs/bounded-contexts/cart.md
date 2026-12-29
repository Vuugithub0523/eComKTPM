# Cart bounded context

## Responsibility and boundaries

Cart owns quantities for a user's or guest's selected Catalog variants. It
stores no product price or inventory count; it validates variant identity
through the public `CatalogPort`, and callers obtain prices from Pricing.

## Storage and operations

The Redis hash keys are `cart:{userId}` and `cart:guest:{guestId}`. Each hash
stores variant UUIDs as fields and positive integer quantities as values, plus
an internal update timestamp. Mutations refresh the configured TTL. Add and
guest-to-user merge are atomic Redis scripts; merge sums matching quantities
and deletes the guest key only after the combined cart fits the supported
integer range.

Authenticated routes derive user identity from the bearer token. Guest routes
use a random UUID as a bearer-like identifier. `POST /cart/merge` requires
authentication and consumes the guest cart after validating its variants.

## API

- `GET /cart`, `POST /cart/items`, `PUT /cart/items/:variantId`,
  `DELETE /cart/items/:variantId`, `DELETE /cart` for an authenticated user.
- Equivalent reads and mutations are available under
  `/cart/guest/:guestId`.
- `POST /cart/merge` merges that guest cart into the authenticated user's cart.

See `CART_TTL_SECONDS` in `.env.example`; the default is 30 days.
