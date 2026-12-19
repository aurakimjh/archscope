import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";

// Pinned Wails 3.1.0 integration patch. Never modify the installed dependency.
const expectedSHA256 = "2d62e54fdc5e44efaba0699176ac04346613bd0e59e286a081013236cc54e17d";
const original = "return response.json();";
export const originalFetch = "response = await fetch(url, { method: 'POST', headers, body: bodyStr });";
export const replacementFetch = "response = await fetch(url, { method: 'POST', headers, body: bodyStr, cache: 'no-store' });";
export const replacement = "return readWailsJSONResponse(response);";
const helper = fileURLToPath(new URL("./wails-response-json.mjs", import.meta.url)).replaceAll("\\", "/");
export const runtimeJSONImport = `import {readWailsJSONResponse} from ${JSON.stringify(helper)};\n`;

export function patchWailsJSONResponse(source) {
  if (createHash("sha256").update(source).digest("hex") !== expectedSHA256 || source.split(original).length !== 2 || source.split(originalFetch).length !== 2)
    throw new Error("Wails JSON response source changed; revalidate the buffer consumption patch");
  // Bound each native UTF-8 text conversion while preserving the full body.
  return runtimeJSONImport + source.replace(original, replacement).replace(originalFetch, replacementFetch);
}

export function wailsJSONResponsePlugin() {
  let patched = false;
  return {
    name: "archscope-wails-json-response",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      if (!id.replaceAll("\\", "/").split("?")[0].endsWith("/node_modules/@wailsio/runtime/dist/runtime.js")) return null;
      const transformed = patchWailsJSONResponse(code);
      patched = true;
      return {code: transformed, map: null};
    },
    generateBundle() {
      if (!patched) throw new Error("Wails JSON response patch was not applied to the production bundle");
    },
  };
}
