// Only freshly decoded, mutable binding replies are accepted here.
// Preserve every UTF-16 code unit, number, container identity and prototype.
// Construct string storage explicitly instead of relying on clone internals.
function copyStringUnits(value: string): string {
  const pieces: string[] = [];
  for (let offset = 0; offset < value.length; offset += 8192) {
    const units = new Array<number>(Math.min(8192, value.length - offset));
    for (let i = 0; i < units.length; i++) units[i] = value.charCodeAt(offset + i);
    pieces.push(String.fromCharCode(...units));
  }
  return pieces.join("");
}

export function ownCaptureReplyStrings<T>(reply: T): T {
  if (reply === null || typeof reply !== "object") return reply;
  const pending: object[] = [reply];
  const seen = new WeakSet<object>();
  while (pending.length) {
    const container = pending.pop()!;
    if (seen.has(container)) continue;
    seen.add(container);
    const record = container as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const child = record[key];
      if (typeof child === "string") record[key] = copyStringUnits(child);
      else if (child !== null && typeof child === "object") pending.push(child);
    }
  }
  return reply;
}
