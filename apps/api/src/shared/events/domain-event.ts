export type DomainEvent<
  TEventType extends string = string,
  TPayload extends Readonly<Record<string, unknown>> = Readonly<
    Record<string, unknown>
  >,
> = Readonly<{
  eventId: string;
  occurredAt: string;
  correlationId: string;
  version: number;
  eventType: TEventType;
  payload: TPayload;
}>;
