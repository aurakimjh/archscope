import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';

const address = '192.168.56.1';
const output = process.argv[2];
assert(output && Object.entries(os.networkInterfaces()).some(([name, addresses]) =>
  name.includes('VirtualBox') && addresses.some(item => item.address === address)));

const server = http.createServer((request, response) => {
  const match = /^\/t613\/([a-f0-9]{12})\/(keep|drop|paused|after)(\?pace=staged)?$/.exec(request.url);
  if (request.method !== 'GET' || !match || request.socket.remoteAddress !== '192.168.56.93') {
    response.writeHead(404).end();
    return;
  }
  if (match[3] && match[2] !== 'keep' && match[2] !== 'drop') {
    response.writeHead(404).end();
    return;
  }
  const body = 'T-613 public synthetic HTTP';
  const paced = Boolean(match[3]);
  appendFileSync(output, JSON.stringify({ marker: match[1], label: match[2], status: 200, paced }) + '\n');
  if (paced) {
    const first = body.repeat(600);
    setTimeout(() => {
      response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(first + body), Connection: 'close' });
      response.write(first);
      setTimeout(() => response.end(body), 1800);
    }, 800);
    return;
  }
  response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body), Connection: 'close' });
  response.end(body);
});
server.listen(80, address, () => console.log('T-613 live COM peer ready'));
