import { CircuitBreaker, CircuitOpenError } from './circuit-breaker';

describe('CircuitBreaker', () => {
  it('moves CLOSED -> OPEN -> HALF_OPEN -> CLOSED', async () => {
    let now = 100;
    const breaker = new CircuitBreaker(2, 50, () => now);
    const fail = async (): Promise<void> => {
      throw new Error('gateway unavailable');
    };
    await expect(breaker.execute(fail)).rejects.toThrow('gateway unavailable');
    await expect(breaker.execute(fail)).rejects.toThrow('gateway unavailable');
    expect(breaker.state).toBe('OPEN');
    await expect(breaker.execute(async () => 'blocked')).rejects.toThrow(
      CircuitOpenError,
    );
    now += 51;
    expect(breaker.state).toBe('HALF_OPEN');
    await expect(breaker.execute(async () => 'ok')).resolves.toBe('ok');
    expect(breaker.state).toBe('CLOSED');
  });

  it('reopens when the half-open probe fails', async () => {
    let now = 0;
    const breaker = new CircuitBreaker(1, 10, () => now);
    await expect(
      breaker.execute(async () => {
        throw new Error('down');
      }),
    ).rejects.toThrow();
    now = 11;
    await expect(
      breaker.execute(async () => {
        throw new Error('still down');
      }),
    ).rejects.toThrow();
    expect(breaker.state).toBe('OPEN');
  });
});
