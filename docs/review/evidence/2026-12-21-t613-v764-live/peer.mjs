import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';

const address = '192.168.56.1';
const output = process.argv[2];
const timingOutput = process.argv[3];
assert(output && Object.entries(os.networkInterfaces()).some(([name, addresses]) =>
  name.includes('VirtualBox') && addresses.some(item => item.address === address)));

const cadence = new Map([
  ['small-fast',        { copies: 1,   head: 0,   tail: 0 }],
  ['small-fast-repeat', { copies: 1,   head: 0,   tail: 0 }],
  ['small-head',        { copies: 1,   head: 150, tail: 0 }],
  ['small-hold',        { copies: 1,   head: 0,   tail: 0 }],
  ['small-tail',        { copies: 1,   head: 0,   tail: 800 }],
  ['large-fast',        { copies: 601, head: 0,   tail: 0 }],
  ['large-head',        { copies: 601, head: 800, tail: 0 }],
  ['large-tail',        { copies: 601, head: 0,   tail: 800 }],
  ['large-split',       { copies: 601, head: 800, tail: 1800 }],
  ['large-split-repeat',{ copies: 601, head: 800, tail: 1800 }],
]);

const server = http.createServer((request, response) => {
  const match = /^\/t613\/([a-f0-9]{12})\/([a-z-]+)(\?pace=staged)?$/.exec(request.url);
  if (request.method !== 'GET' || !match || request.socket.remoteAddress !== '192.168.56.93') {
    response.writeHead(404).end();
    return;
  }
  const [, marker, label, pace] = match;
  const profile = cadence.get(label);
  const standard = ['keep', 'drop', 'paused', 'after'].includes(label);
  if ((!standard && !profile) || (pace && label !== 'keep' && label !== 'drop')) {
    response.writeHead(404).end();
    return;
  }
  const body = 'T-613 public synthetic HTTP';
  const paced = Boolean(pace);
  const requestSeen = process.hrtime.bigint();
  const elapsedMs = () => Number(process.hrtime.bigint() - requestSeen) / 1000000;
  let headersQueuedMs;
  const writeHeaders = length => {
    headersQueuedMs = elapsedMs();
    response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store',
      'Content-Length': length, Connection: 'close' });
  };
  if (timingOutput) {
    response.once('finish', () => {
      appendFileSync(timingOutput, JSON.stringify({ marker, label, headersQueuedMs,
        responseFinishedMs: elapsedMs() }) + '\n');
    });
  }
  appendFileSync(output, JSON.stringify({ marker, label, status: 200, paced }) + '\n');
  if (profile) {
    const content = body.repeat(profile.copies);
    const send = () => {
      writeHeaders(Buffer.byteLength(content));
      if (profile.tail === 0) {
        response.end(content);
        return;
      }
      const midpoint = Math.floor(content.length / 2);
      response.write(content.slice(0, midpoint));
      setTimeout(() => response.end(content.slice(midpoint)), profile.tail);
    };
    if (profile.head) setTimeout(send, profile.head);
    else send();
    return;
  }
  if (paced) {
    const first = body.repeat(600);
    setTimeout(() => {
      writeHeaders(Buffer.byteLength(first + body));
      response.write(first);
      setTimeout(() => response.end(body), 1800);
    }, 800);
    return;
  }
  writeHeaders(Buffer.byteLength(body));
  response.end(body);
});
server.listen(80, address, () => console.log('T-613 live COM peer ready'));
