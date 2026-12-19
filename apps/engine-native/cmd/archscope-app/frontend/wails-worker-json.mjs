// Transfer the complete input to one short-lived decoder/JSON-parser realm.
// The retained reply is a structured clone of the values, not a view onto the
// native full-response input string. No GC, truncation or history cap is used.
export const jsonWorkerProtocol = 'archscope-binding-json-v1';

export async function readWailsWorkerJSON(response, createWorker) {
  const bytes = await response.arrayBuffer();
  const worker = createWorker();
  return new Promise((resolve, reject) => {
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
