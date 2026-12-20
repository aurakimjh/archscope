import { createServer } from 'node:http';
import { cases } from './timing-cases.mjs';

createServer((request, response) => {
  if (request.url === '/health') { response.end('t613-live-timing'); return; }
  const fixture = cases.find(item => request.url === `/timing/${item.name}` && request.method === item.method);
  if (!fixture) { response.writeHead(404); response.end(); return; }
  setTimeout(() => {
    if (fixture.status === 0) { request.socket.destroy(); return; }
    const payload = Buffer.from(JSON.stringify({ marker: fixture.name }));
    response.writeHead(fixture.status, { 'Content-Type': fixture.mime, 'Content-Length': payload.length, 'Cache-Control': 'no-store' });
    response.end(payload);
  }, fixture.delayMs);
}).listen(8000, '0.0.0.0');
