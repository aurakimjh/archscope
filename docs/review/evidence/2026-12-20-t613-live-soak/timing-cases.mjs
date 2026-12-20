import http from 'node:http';

export const cases = [
  { name: 'fast', producer: 'A', method: 'GET', status: 200, mime: 'text/plain', delayMs: 20 },
  { name: 'slow-503', producer: 'A', method: 'POST', status: 503, mime: 'application/json', delayMs: 350 },
  { name: 'wait-503', producer: 'A', method: 'POST', status: 503, mime: 'application/json', delayMs: 170 },
  { name: 'miss-404', producer: 'B', method: 'GET', status: 404, mime: 'text/plain', delayMs: 60 },
  { name: 'slow-ok', producer: 'B', method: 'POST', status: 200, mime: 'application/json', delayMs: 450 },
  { name: 'disconnect', producer: 'B', method: 'GET', status: 0, mime: '', delayMs: 40 },
];

export function issue(origin, proxyPort, fixture) {
  return new Promise((resolve, reject) => {
    const destination = new URL(`/timing/${fixture.name}`, origin);
    const request = http.request({ hostname: '127.0.0.1', port: proxyPort, method: fixture.method,
      path: destination.href, headers: { Host: destination.host, Connection: 'close' }, agent: false, timeout: 6000 }, response => {
      response.on('error', reject);
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.on('error', reject);
    request.on('timeout', () => request.destroy(new Error(`Fixture timeout: ${fixture.name}`)));
    request.end();
  });
}

if (process.send) {
  process.on('message', async ({ origin, proxyPort, name }) => {
    try { process.send({ status: await issue(origin, proxyPort, cases.find(item => item.name === name)) }); }
    catch (error) { process.send({ error: error.message }); }
  });
}
