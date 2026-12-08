import 'ts-node/register';
import { createHmac } from 'node:crypto';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import knexFactory, { type Knex } from 'knex';
import { runModuleMigrations } from '../../../shared/migrations/run-migrations';
import { OutboxWriter } from '../../../shared/messaging/outbox/outbox-writer';
import { PaymentAggregate } from '../domain/payment.aggregate';
import { ProcessVnpayIpnHandler } from '../application/commands/process-vnpay-ipn.handler';
import { KnexPaymentEventOutbox } from './payment-event-outbox';
import { KnexPaymentRepository } from './payment.repository';
import { KnexPaymentUnitOfWork } from './payment-unit-of-work';
import { VnpayAdapter, VnpaySignatureVerifier } from './gateways/vnpay.adapter';

jest.setTimeout(300_000);

describe('Payment VNPay IPN persistence contract', () => {
  let postgres: StartedPostgreSqlContainer;
  let knex: Knex;
  let payments: KnexPaymentRepository;
  let handler: ProcessVnpayIpnHandler<Knex.Transaction>;
  const secret = 'payment-integration-secret';
  const paymentId = '00000000-0000-4000-8000-000000000001';

  const signedIpn = (): Record<string, string> => {
    const fields = {
      vnp_TxnRef: paymentId,
      vnp_TransactionNo: 'integration-txn-1',
      vnp_Amount: '15000000',
      vnp_CurrCode: 'VND',
      vnp_ResponseCode: '00',
      vnp_TransactionStatus: '00',
      vnp_PayDate: '20261201070000',
    };
    const data = Object.keys(fields)
      .sort()
      .map(
        (key) =>
          `${key}=${encodeURIComponent(fields[key as keyof typeof fields])}`,
      )
      .join('&');
    return {
      ...fields,
      vnp_SecureHash: createHmac('sha512', secret).update(data).digest('hex'),
    };
  };

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('ecom')
      .withUsername('payment-test')
      .withPassword('payment-test-password')
      .withStartupTimeout(180_000)
      .start();
    knex = knexFactory({
      client: 'pg',
      connection: postgres.getConnectionUri(),
    });
    await runModuleMigrations(knex);
    payments = new KnexPaymentRepository(knex);
    const adapter = new VnpayAdapter(new VnpaySignatureVerifier(secret), {
      tmnCode: 'TESTCODE',
      payUrl: 'https://sandbox.test/pay',
      returnUrl: 'https://merchant.test/return',
      ipAddress: '127.0.0.1',
      secret,
    });
    handler = new ProcessVnpayIpnHandler(
      adapter,
      payments,
      new KnexPaymentUnitOfWork(knex),
      new KnexPaymentEventOutbox(new OutboxWriter()),
    );
  });

  afterAll(async () => {
    await knex?.destroy();
    await postgres?.stop();
  });

  beforeEach(async () => {
    await knex.raw(
      'TRUNCATE TABLE payment.refunds, payment.payments, payment.outbox, payment.processed_events CASCADE',
    );
    const payment = PaymentAggregate.create({
      id: paymentId,
      orderId: 'order-1',
      userId: 'user-1',
      method: 'VNPAY',
      amount: 150_000,
      currency: 'VND',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    await knex.transaction((transaction) =>
      payments.save(payment, transaction),
    );
  });

  it('applies three identical IPNs once and writes one outbox event', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expect(
        handler.execute(signedIpn(), 'trace-payment'),
      ).resolves.toMatchObject({ RspCode: '00' });
    }
    const payment = await knex
      .withSchema('payment')
      .table('payments')
      .where('id', paymentId)
      .first();
    const events = await knex
      .withSchema('payment')
      .table('outbox')
      .where('event_type', 'PaymentSucceeded');
    expect(payment?.status).toBe('SUCCEEDED');
    expect(payment?.gateway_transaction_id).toBe('integration-txn-1');
    expect(events).toHaveLength(1);
  });

  it('rejects a bad signature without changing the payment', async () => {
    const tampered = { ...signedIpn(), vnp_Amount: '1' };
    await expect(
      handler.execute(tampered, 'trace-payment'),
    ).resolves.toMatchObject({ RspCode: '97' });
    const payment = await knex
      .withSchema('payment')
      .table('payments')
      .where('id', paymentId)
      .first();
    const events = await knex
      .withSchema('payment')
      .table('outbox')
      .select('event_id');
    expect(payment?.status).toBe('PENDING');
    expect(events).toHaveLength(0);
  });
});
