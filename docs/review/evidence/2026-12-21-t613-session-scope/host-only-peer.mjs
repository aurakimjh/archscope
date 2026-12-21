import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';

const address = '192.168.56.1';
const log = process.argv[2];
assert(log, 'a scratch receipt path is required');
assert(Object.entries(os.networkInterfaces()).some(([name, interfaces]) =>
  name.includes('VirtualBox') && interfaces.some(entry => entry.address === address)));
const peer = http.createServer((request, response) => {
  const match = /^\/scope\/(?:ready|((?:base|all|current|selected|stale)-[a-f0-9]{12}-(?:service|current|other)-[12]))$/.exec(request.url);
  if (request.method !== 'GET' || !match || ![address, '192.168.56.93'].includes(request.socket.remoteAddress)) {
    response.writeHead(404).end();
    return;
  }
  const marker = match[1] ?? 'ready';
  const body = 'T613:' + marker;
  response.writeHead(200, { 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(body) });
  response.end(body);
  appendFileSync(log, JSON.stringify({ marker, source: request.socket.remoteAddress, status: 200 }) + '\n');
});
peer.listen(80, address, () => console.log('T-613 peer listening on the owned VirtualBox host-only adapter'));
