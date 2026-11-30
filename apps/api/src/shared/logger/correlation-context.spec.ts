import { CorrelationContext } from './correlation-context';

describe('CorrelationContext', () => {
  it('keeps the correlation id available in the async execution context', async () => {
    const context = new CorrelationContext();

    await new Promise<void>((resolve) => {
      context.run('request-123', () => {
        setImmediate(() => {
          expect(context.correlationId).toBe('request-123');
          resolve();
        });
      });
    });
  });
});
