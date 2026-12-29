import type { RedisClientType } from 'redis';
import type { CartRepository } from '../application/cart.ports';
import type { CartItem, CartOwner, CartSnapshot } from '../domain/cart';
import { assertValidOwner } from '../domain/cart';

const UPDATED_AT_FIELD = '_updatedAt';

const ADD_CART_ITEM_SCRIPT = `
local current = tonumber(redis.call('HGET', KEYS[1], ARGV[1]) or '0')
local increment = tonumber(ARGV[2])
if current + increment > 9007199254740991 then
  return redis.error_reply('Cart quantity exceeds the safe integer range')
end
redis.call('HINCRBY', KEYS[1], ARGV[1], increment)
redis.call('HSET', KEYS[1], ARGV[3], ARGV[4])
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[5]))
return current + increment
`;

const MERGE_GUEST_CART_SCRIPT = `
local guest = redis.call('HGETALL', KEYS[1])
if #guest == 0 then
  return 0
end
for i = 1, #guest, 2 do
  if guest[i] ~= ARGV[1] then
    local current = tonumber(redis.call('HGET', KEYS[2], guest[i]) or '0')
    local increment = tonumber(guest[i + 1])
    if current + increment > 9007199254740991 then
      return redis.error_reply('Cart quantity exceeds the safe integer range')
    end
  end
end
for i = 1, #guest, 2 do
  if guest[i] ~= ARGV[1] then
    redis.call('HINCRBY', KEYS[2], guest[i], tonumber(guest[i + 1]))
  end
end
redis.call('HSET', KEYS[2], ARGV[1], ARGV[2])
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
redis.call('DEL', KEYS[1])
return (#guest - 2) / 2
`;

export class RedisCartRepository implements CartRepository {
  constructor(
    private readonly redis: RedisClientType,
    private readonly ttlSeconds: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async get(owner: CartOwner): Promise<CartSnapshot> {
    assertValidOwner(owner);
    const data = await this.redis.hGetAll(this.key(owner));
    const updatedAt = data[UPDATED_AT_FIELD] ?? null;
    const items: CartItem[] = [];
    for (const [variantId, rawQuantity] of Object.entries(data)) {
      if (variantId === UPDATED_AT_FIELD) {
        continue;
      }
      const quantity = Number(rawQuantity);
      if (!Number.isSafeInteger(quantity) || quantity <= 0) {
        throw new Error(`Invalid stored cart quantity for ${variantId}`);
      }
      items.push({ variantId, quantity });
    }
    items.sort((left, right) => left.variantId.localeCompare(right.variantId));
    return { owner, items, updatedAt };
  }

  async add(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot> {
    assertValidOwner(owner);
    const key = this.key(owner);
    await this.redis.eval(ADD_CART_ITEM_SCRIPT, {
      keys: [key],
      arguments: [
        variantId,
        quantity.toString(),
        UPDATED_AT_FIELD,
        this.now().toISOString(),
        this.ttlSeconds.toString(),
      ],
    });
    return this.get(owner);
  }

  async setQuantity(
    owner: CartOwner,
    variantId: string,
    quantity: number,
  ): Promise<CartSnapshot> {
    assertValidOwner(owner);
    const key = this.key(owner);
    await this.redis
      .multi()
      .hSet(key, variantId, quantity.toString())
      .hSet(key, UPDATED_AT_FIELD, this.now().toISOString())
      .expire(key, this.ttlSeconds)
      .exec();
    return this.get(owner);
  }

  async remove(owner: CartOwner, variantId: string): Promise<CartSnapshot> {
    assertValidOwner(owner);
    const key = this.key(owner);
    await this.redis
      .multi()
      .hDel(key, variantId)
      .hSet(key, UPDATED_AT_FIELD, this.now().toISOString())
      .expire(key, this.ttlSeconds)
      .exec();
    return this.get(owner);
  }

  async clear(owner: CartOwner): Promise<void> {
    assertValidOwner(owner);
    await this.redis.del(this.key(owner));
  }

  async mergeGuestIntoUser(
    userId: string,
    guestId: string,
  ): Promise<CartSnapshot> {
    const user: CartOwner = { type: 'user', id: userId };
    const guest: CartOwner = { type: 'guest', id: guestId };
    assertValidOwner(user);
    assertValidOwner(guest);
    await this.redis.eval(MERGE_GUEST_CART_SCRIPT, {
      keys: [this.key(guest), this.key(user)],
      arguments: [
        UPDATED_AT_FIELD,
        this.now().toISOString(),
        this.ttlSeconds.toString(),
      ],
    });
    return this.get(user);
  }

  private key(owner: CartOwner): string {
    return owner.type === 'user'
      ? `cart:{${owner.id}}`
      : `cart:guest:{${owner.id}}`;
  }
}
