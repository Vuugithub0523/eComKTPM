import { createServer } from 'node:http';
import { startNotificationConsumer } from './notification-consumer';

const port = Number(process.env.PORT ?? 3002);

async function bootstrap(): Promise<void> {
  const rabbitUrl = process.env.RABBITMQ_URL;
  if (!rabbitUrl) {
    throw new Error('RABBITMQ_URL must be set for the notification consumer');
  }

  const connection = await startNotificationConsumer(rabbitUrl);
  const server = createServer((request, response) => {
    if (request.url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ status: 'ok' }));
      return;
    }

    response.writeHead(404);
    response.end();
  });

  connection.once('close', () => {
    server.close(() => {
      process.exitCode = 1;
    });
  });
  server.listen(port, '0.0.0.0');
}

void bootstrap();
