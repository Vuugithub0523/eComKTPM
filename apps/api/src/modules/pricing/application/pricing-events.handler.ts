import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { DomainEvent } from '../../../shared/events/domain-event';
import { InvalidMemberTierError } from './pricing.errors';
import { isMemberTier } from './pricing.policy';
import type { PricingService } from './pricing.service';
import { PRICING_EVENT_HANDLER } from './pricing.tokens';

export type PricingEventOperations = Pick<
  PricingService,
  | 'saveMemberTier'
  | 'attachHeldVouchers'
  | 'releaseOrderVouchers'
  | 'recordPriceVersion'
>;

@Injectable()
export class PricingEventsHandler {
  constructor(
    @Inject(PRICING_EVENT_HANDLER)
    private readonly pricing: PricingEventOperations,
  ) {}

  async handle(
    event: DomainEvent,
    transaction: Knex.Transaction,
  ): Promise<void> {
    if (event.eventType === 'UserRegistered') {
      const userId = requiredString(event.payload, 'userId');
      const tier = event.payload.initialTier ?? 3;
      if (!isMemberTier(tier)) {
        throw new InvalidMemberTierError('UserRegistered has an invalid tier');
      }
      await this.pricing.saveMemberTier(
        userId,
        tier,
        event.version,
        transaction,
      );
      return;
    }

    if (event.eventType === 'MemberTierChanged') {
      const userId = requiredString(event.payload, 'userId');
      const tier = event.payload.newTier;
      if (!isMemberTier(tier)) {
        throw new InvalidMemberTierError(
          'MemberTierChanged has an invalid newTier',
        );
      }
      await this.pricing.saveMemberTier(
        userId,
        tier,
        event.version,
        transaction,
      );
      return;
    }

    if (event.eventType === 'PriceChanged') {
      const variantId = requiredString(event.payload, 'variantId');
      const version = requiredInteger(event.payload, 'version');
      const price = requiredNonNegativeNumber(event.payload, 'newPrice');
      await this.pricing.recordPriceVersion(
        variantId,
        version,
        price,
        new Date(event.occurredAt),
        transaction,
      );
      return;
    }

    if (event.eventType === 'OrderCreated') {
      const orderId = requiredString(event.payload, 'orderId');
      const voucherCodes = optionalVoucherCodes(event.payload);
      if (voucherCodes.length === 0) {
        return;
      }
      const userId = requiredString(event.payload, 'customerId');
      await this.pricing.attachHeldVouchers(
        userId,
        orderId,
        new Date(event.occurredAt),
        voucherCodes,
        transaction,
      );
      return;
    }

    function optionalVoucherCodes(
      payload: Readonly<Record<string, unknown>>,
    ): string[] {
      const raw =
        payload.voucherCodes ??
        (typeof payload.voucherCode === 'string' ? [payload.voucherCode] : []);
      if (
        !Array.isArray(raw) ||
        !raw.every((code) => typeof code === 'string' && code.length > 0)
      ) {
        throw new Error(
          'OrderCreated voucherCodes must be an array of strings',
        );
      }
      return raw;
    }

    if (event.eventType === 'OrderCancelled') {
      const orderId = requiredString(event.payload, 'orderId');
      await this.pricing.releaseOrderVouchers(orderId, transaction);
    }
  }
}

function requiredString(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): string {
  const value = payload[key];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Event payload field ${key} is required`);
  }
  return value;
}

function requiredInteger(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): number {
  const value = payload[key];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new Error(`Event payload field ${key} must be a positive integer`);
  }
  return value;
}

function requiredNonNegativeNumber(
  payload: Readonly<Record<string, unknown>>,
  key: string,
): number {
  const value = payload[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`Event payload field ${key} must be a non-negative number`);
  }
  return value;
}
