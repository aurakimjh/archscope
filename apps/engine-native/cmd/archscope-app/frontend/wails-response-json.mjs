// Decode the complete JSON response with bounded native text conversions.
// This is not a streaming JSON parser and never truncates the response.
export const JSON_DECODE_CHUNK_BYTES = 32 * 1024;

export async function readWailsJSONResponse(response) {
  if (response.bodyUsed) throw new TypeError("Response body has already been consumed");
  if (!response.body) return JSON.parse("");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  const parts = [];
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      for (let offset = 0; offset < value.byteLength; offset += JSON_DECODE_CHUNK_BYTES) {
        const text = decoder.decode(value.subarray(offset, offset + JSON_DECODE_CHUNK_BYTES), {stream: true});
        if (text) parts.push(text);
      }
    }
    const tail = decoder.decode();
    if (tail) parts.push(tail);
  } finally {
    reader.releaseLock();
  }
  // Joining chunks keeps the full parse input in JS-managed string storage,
  // rather than asking the native decoder for one large wide-string buffer.
  return JSON.parse(parts.join(""));
}
