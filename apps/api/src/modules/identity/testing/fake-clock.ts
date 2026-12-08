import type { Clock } from '../application/ports/clock';

export class FakeClock implements Clock {
  constructor(private current = new Date('2026-12-08T00:00:00.000Z')) {}

  now(): Date {
    return new Date(this.current);
  }

  advance(milliseconds: number): void {
    this.current = new Date(this.current.getTime() + milliseconds);
  }

  set(date: Date): void {
    this.current = new Date(date);
  }
}
