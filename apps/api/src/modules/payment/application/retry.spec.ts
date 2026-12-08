import { Retrier } from './retry';

describe('Retrier', () => {
  it('retries temporary failures with exponential backoff and returns success', async () => {
    const delays: number[] = [];
    let calls = 0;
    const retrier = new Retrier(
      { attempts: 3, baseDelayMs: 10, maxDelayMs: 50 },
      async (delay) => {
        delays.push(delay);
      },
    );
    await expect(
      retrier.execute(async () => {
        calls += 1;
        if (calls < 3) throw new Error('temporary');
        return 'done';
      }),
    ).resolves.toBe('done');
    expect(calls).toBe(3);
    expect(delays).toEqual([10, 20]);
  });

  it('does not retry errors marked permanent', async () => {
    const operation = jest.fn().mockRejectedValue(new Error('bad request'));
    const retrier = new Retrier(
      { attempts: 3, baseDelayMs: 10, maxDelayMs: 50 },
      async () => undefined,
    );
    await expect(retrier.execute(operation, () => false)).rejects.toThrow(
      'bad request',
    );
    expect(operation).toHaveBeenCalledTimes(1);
  });
});
