// Transfer the complete input to one short-lived decoder/JSON-parser realm.
// The retained reply is a structured clone of the values, not a view onto the
// native full-response input string. No GC, truncation or history cap is used.
export const jsonWorkerProtocol = 'archscope-binding-json-v1';
// An execution-path threshold, never a payload limit. Keep small status RPCs
// cheap; the complete larger replies get an explicitly owned parser lifetime.
export const inlineJSONBytes = 64 * 1024;

export async function readWailsWorkerJSON(response, createWorker) {
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength <= inlineJSONBytes)
    return JSON.parse(new TextDecoder().decode(bytes));
  return parseWailsJSONBytesInWorker(bytes, createWorker);
}

export function parseWailsJSONBytesInWorker(bytes, createWorker) {
  return new Promise((resolve, reject) => {
    const worker = createWorker();
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      error ? reject(error) : resolve(value);
    };
    worker.onmessage = ({data}) => {
      if (!data || data.protocol !== jsonWorkerProtocol || typeof data.ok !== 'boolean') {
        finish(new Error('Invalid binding JSON worker reply'));
      } else if (data.ok) {
        finish(null, data.value);
      } else {
        const constructors = {SyntaxError, TypeError, RangeError, Error};
        const ErrorType = Object.hasOwn(constructors, data.name) ? constructors[data.name] : Error;
        finish(new ErrorType(typeof data.message === 'string' ? data.message : 'Binding JSON parse failed'));
      }
    };
    worker.onerror = event => {
      event.preventDefault?.();
      finish(new Error('Binding JSON worker failed'));
    };
    worker.onmessageerror = () => finish(new Error('Binding JSON worker reply could not be cloned'));
    try { worker.postMessage(bytes, [bytes]); }
    catch (error) { finish(error); }
  });
}
