// Wails 3.1.0 HTTP transport, kept verbatim inside an owned worker scope.
// Copyright Lea Anthony, Wails contributors; MIT (see shipped Wails notice).
// The build and regression check this body against the exact installed source.
import {nanoid} from './node_modules/@wailsio/runtime/dist/nanoid.js';
class RuntimeError extends Error {constructor(message,options){super(message,options);this.name='RuntimeError';}}
export async function callOwnedHTTP(request, fetch = globalThis.fetch) {
    var _a, _b;
    const {originURL,clientId,objectID,method,windowName,args}=request;
    const runtimeURL=()=>originURL;
    const CHUNK_THRESHOLD=512*1024;
    let url = new URL(runtimeURL());
    let body = {
        object: objectID,
        method
    };
    if (args !== null && args !== undefined) {
        body.args = args;
    }
    let headers = {
        ["x-wails-client-id"]: clientId,
        ["Content-Type"]: "application/json"
    };
    if (windowName) {
        headers["x-wails-window-name"] = windowName;
    }
    const bodyStr = JSON.stringify(body);
    let response;
    if (bodyStr.length > CHUNK_THRESHOLD) {
        response = await sendChunked(url, headers, bodyStr);
    }
    else {
        response = await fetch(url, { method: 'POST', headers, body: bodyStr });
    }
    if (!response.ok) {
        const ct = response.headers.get("Content-Type");
        if (ct === null || ct === void 0 ? void 0 : ct.includes("application/json")) {
            const json = await response.json();
            let err;
            switch (json.kind) {
                case "ReferenceError":
                    err = new ReferenceError(json.message);
                    break;
                case "TypeError":
                    err = new TypeError(json.message);
                    break;
                case "RuntimeError":
                    err = new RuntimeError(json.message);
                    break;
                default: err = new Error(json.message);
            }
            err.cause = json.cause;
            throw err;
        }
        throw new Error(await response.text());
    }
    if (((_b = (_a = response.headers.get("Content-Type")) === null || _a === void 0 ? void 0 : _a.indexOf("application/json")) !== null && _b !== void 0 ? _b : -1) !== -1) {
        return response.json();
    }
    else {
        return response.text();
    }
async function sendChunked(url, headers, bodyStr) {
    const chunkId = nanoid();
    const bodyBytes = new TextEncoder().encode(bodyStr);
    const totalChunks = Math.ceil(bodyBytes.length / CHUNK_THRESHOLD);
    for (let i = 0; i < totalChunks - 1; i++) {
        const chunk = bodyBytes.subarray(i * CHUNK_THRESHOLD, (i + 1) * CHUNK_THRESHOLD);
        const resp = await fetch(url, {
            method: 'POST',
            headers: Object.assign(Object.assign({}, headers), { 'x-wails-chunk-id': chunkId, 'x-wails-chunk-index': String(i), 'x-wails-chunk-total': String(totalChunks) }),
            body: chunk,
        });
        if (!resp.ok) {
            throw new Error(await resp.text());
        }
    }
    return fetch(url, {
        method: 'POST',
        headers: Object.assign(Object.assign({}, headers), { 'x-wails-chunk-id': chunkId, 'x-wails-chunk-index': String(totalChunks - 1), 'x-wails-chunk-total': String(totalChunks) }),
        body: bodyBytes.subarray((totalChunks - 1) * CHUNK_THRESHOLD),
    });
}
}
