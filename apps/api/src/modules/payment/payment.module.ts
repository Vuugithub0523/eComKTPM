import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { Knex } from 'knex';
import { KNEX } from '../../shared/database/database.module';
import { KnexPaymentEventOutbox } from './infrastructure/payment-event-outbox';
import { KnexPaymentRepository } from './infrastructure/payment.repository';
import { KnexPaymentUnitOfWork } from './infrastructure/payment-unit-of-work';
import { VnpayAdapter } from './infrastructure/gateways/vnpay.adapter';
import { VnpayFactory } from './infrastructure/gateways/vnpay.factory';
import { MockMomoFactory } from './infrastructure/gateways/mock-momo.factory';
import { ProcessVnpayIpnHandler } from './application/commands/process-vnpay-ipn.handler';
import { RefundPaymentHandler } from './application/commands/refund-payment.handler';
import { StartPaymentHandler } from './application/commands/start-payment.handler';
import { PaymentOrderEventsHandler } from './application/consumers/order-events.handler';
import { PaymentEventsConsumer } from './infrastructure/consumers/payment-events.consumer';
import { CodStrategy } from './application/strategies/cod.strategy';
import { VnpayStrategy } from './application/strategies/vnpay.strategy';
import { MockMomoStrategy } from './application/strategies/mock-momo.strategy';
import { PaymentStrategyFactory } from './application/strategies/payment-strategy.factory';
import {
  PAYMENT_EVENT_OUTBOX,
  PAYMENT_ORDER_EVENTS_HANDLER,
  PAYMENT_REFUND_HANDLER,
  PAYMENT_REPOSITORY,
  PAYMENT_SANDBOX_TESTING_ENABLED,
  PAYMENT_START_HANDLER,
  PAYMENT_UNIT_OF_WORK,
  VNPAY_ADAPTER,
  VNPAY_CONFIGURED,
  VNPAY_FACTORY,
  VNPAY_IPN_HANDLER,
} from './payment.tokens';
import { VnpayIpnController } from './presentation/vnpay-ipn.controller';

function createVnpayFactory(config: ConfigService): VnpayFactory {
  return new VnpayFactory({
    tmnCode: config.get<string>('VNPAY_TMN_CODE')?.trim() || 'NOT_CONFIGURED',
    // Random fallback keeps the app bootable while IPN remains disabled.
    secret: config.get<string>('VNPAY_HASH_SECRET')?.trim() || randomUUID(),
    payUrl:
      config.get<string>('VNPAY_PAYMENT_URL') ||
      'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    refundUrl:
      config.get<string>('VNPAY_REFUND_URL') ||
      'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction',
    returnUrl:
      config.get<string>('VNPAY_RETURN_URL') ||
      'http://localhost:3001/payments/vnpay/return',
    ipAddress: config.get<string>('VNPAY_IP_ADDRESS') || '127.0.0.1',
    refundActor: config.get<string>('VNPAY_REFUND_ACTOR') || 'ecom-system',
  });
}

@Module({
  controllers: [VnpayIpnController],
  providers: [
    {
      provide: PAYMENT_REPOSITORY,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexPaymentRepository(knex),
    },
    {
      provide: PAYMENT_UNIT_OF_WORK,
      inject: [KNEX],
      useFactory: (knex: Knex) => new KnexPaymentUnitOfWork(knex),
    },
    {
      provide: PAYMENT_EVENT_OUTBOX,
      useFactory: () => new KnexPaymentEventOutbox(),
    },
    {
      provide: VNPAY_CONFIGURED,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        Boolean(
          config.get<string>('VNPAY_TMN_CODE')?.trim() &&
          config.get<string>('VNPAY_HASH_SECRET')?.trim(),
        ),
    },
    {
      provide: PAYMENT_SANDBOX_TESTING_ENABLED,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        config.get<string>('NODE_ENV') !== 'production' ||
        config.get<string>('PAYMENT_SANDBOX_TESTING_ENABLED') === 'true',
    },
    {
      provide: VNPAY_FACTORY,
      inject: [ConfigService],
      useFactory: createVnpayFactory,
    },
    {
      provide: VNPAY_ADAPTER,
      inject: [VNPAY_FACTORY],
      useFactory: (factory: VnpayFactory) =>
        factory.createProcessor() as VnpayAdapter,
    },
    {
      provide: PAYMENT_START_HANDLER,
      inject: [
        VNPAY_FACTORY,
        PAYMENT_REPOSITORY,
        PAYMENT_UNIT_OF_WORK,
        PAYMENT_EVENT_OUTBOX,
      ],
      useFactory: (
        gatewayFactory: VnpayFactory,
        payments: KnexPaymentRepository,
        unitOfWork: KnexPaymentUnitOfWork,
        outbox: KnexPaymentEventOutbox,
      ) =>
        new StartPaymentHandler(
          new PaymentStrategyFactory([
            new CodStrategy(),
            new VnpayStrategy(gatewayFactory),
            new MockMomoStrategy(new MockMomoFactory()),
          ]),
          payments,
          unitOfWork,
          outbox,
        ),
    },
    {
      provide: VNPAY_IPN_HANDLER,
      inject: [
        VNPAY_ADAPTER,
        PAYMENT_REPOSITORY,
        PAYMENT_UNIT_OF_WORK,
        PAYMENT_EVENT_OUTBOX,
      ],
      useFactory: (
        adapter: VnpayAdapter,
        payments: KnexPaymentRepository,
        unitOfWork: KnexPaymentUnitOfWork,
        outbox: KnexPaymentEventOutbox,
      ) => new ProcessVnpayIpnHandler(adapter, payments, unitOfWork, outbox),
    },
    {
      provide: PAYMENT_REFUND_HANDLER,
      inject: [
        VNPAY_ADAPTER,
        PAYMENT_REPOSITORY,
        PAYMENT_UNIT_OF_WORK,
        PAYMENT_EVENT_OUTBOX,
      ],
      useFactory: (
        processor: VnpayAdapter,
        payments: KnexPaymentRepository,
        unitOfWork: KnexPaymentUnitOfWork,
        outbox: KnexPaymentEventOutbox,
      ) => new RefundPaymentHandler(processor, payments, unitOfWork, outbox),
    },
    {
      provide: PAYMENT_ORDER_EVENTS_HANDLER,
      inject: [
        PAYMENT_REPOSITORY,
        PAYMENT_START_HANDLER,
        PAYMENT_REFUND_HANDLER,
      ],
      useFactory: (
        payments: KnexPaymentRepository,
        startPayment: StartPaymentHandler<Knex.Transaction>,
        refundPayment: RefundPaymentHandler<Knex.Transaction>,
      ) => new PaymentOrderEventsHandler(payments, startPayment, refundPayment),
    },
    PaymentEventsConsumer,
  ],
  exports: [
    PAYMENT_START_HANDLER,
    PAYMENT_REFUND_HANDLER,
    PAYMENT_REPOSITORY,
    PAYMENT_UNIT_OF_WORK,
    PAYMENT_EVENT_OUTBOX,
  ],
})
export class PaymentModule {}
