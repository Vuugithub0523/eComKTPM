import http from 'k6/http';
import { check } from 'k6';

export const options = {
  vus: 1,
  iterations: 1,
};

export default function () {
  const response = http.get(__ENV.API_URL || 'http://127.0.0.1:3001/health');
  check(response, {
    'health endpoint returns 200': (result) => result.status === 200,
    'health endpoint returns ready status': (result) =>
      result.json('status') === 'ok',
    'correlation id is returned': (result) =>
      Object.entries(result.headers).some(
        ([key, value]) =>
          key.toLowerCase() === 'x-correlation-id' && value.length > 0,
      ),
  });
}
