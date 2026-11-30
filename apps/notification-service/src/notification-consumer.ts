import { connect, type ChannelModel } from 'amqplib';

type EventEnvelope = Readonly<{
  eventId: string;
  eventType: string;
  correlationId: string;
}>;

const EXCHANGE_NAME = 'domain.events';
const QUEUE_NAME = 'notifications';

function decodeEnvelope(content: Buffer): EventEnvelope {
  const parsed: unknown = JSON.parse(content.toString('utf8'));
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('Message must contain a domain event object');
  }
  const event = parsed as Partial<EventEnvelope>;
  if (
    typeof event.eventId !== 'string' ||
    typeof event.eventType !== 'string' ||
    typeof event.correlationId !== 'string'
  ) {
    throw new Error('Message has an invalid domain event envelope');
  }
  return event as EventEnvelope;
}

export async function startNotificationConsumer(
  url: string,
): Promise<ChannelModel> {
  const connection = await connect(url);
  connection.on('error', (error: Error) => {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        message: 'RabbitMQ connection error',
        error: error.message,
      }),
    );
  });
  const channel = await connection.createChannel();
  channel.on('error', (error: Error) => {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        message: 'RabbitMQ channel error',
        error: error.message,
      }),
    );
  });
  await channel.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
  await channel.assertQueue(QUEUE_NAME, { durable: true });
  await channel.bindQueue(QUEUE_NAME, EXCHANGE_NAME, '#');
  await channel.prefetch(1);
  await channel.consume(
    QUEUE_NAME,
    (message) => {
      if (!message) {
        return;
      }

      try {
        const event = decodeEnvelope(message.content);
        console.log(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: 'info',
            message: 'Notification event received',
            eventId: event.eventId,
            eventType: event.eventType,
            correlationId: event.correlationId,
          }),
        );
        channel.ack(message);
      } catch (error) {
        console.error(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: 'error',
            message: 'Invalid notification event rejected',
            error: error instanceof Error ? error.message : String(error),
          }),
        );
        channel.nack(message, false, false);
      }
    },
    { noAck: false },
  );
  return connection;
}
