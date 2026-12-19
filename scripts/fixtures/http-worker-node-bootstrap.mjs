import {parentPort,workerData} from 'node:worker_threads';
globalThis.self={postMessage:value=>parentPort.postMessage(value),close:()=>parentPort.close()};
await import(workerData.entry);
parentPort.on('message',data=>self.onmessage({data}));
