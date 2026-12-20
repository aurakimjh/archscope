import { createServer } from 'node:http';

const body = Buffer.from(JSON.stringify({ marker: 'desktop-soak-origin', ok: true }));
createServer((_request, response) => {
  response.writeHead(200, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Content-Length': body.length,
  });
  response.end(body);
}).listen(8000, '0.0.0.0');
