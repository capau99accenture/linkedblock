/**
 * Deterministic canonical JSON serialization (JCS-style, RFC 8785 subset):
 * object keys sorted by UTF-16 code units, no insignificant whitespace,
 * `undefined` members omitted. Dates must be converted to ISO strings first.
 */
export function canonicalize(value: unknown): string {
  if (value === null) return "null";
  switch (typeof value) {
    case "boolean":
      return value ? "true" : "false";
    case "number":
      if (!Number.isFinite(value)) throw new TypeError("Non-finite numbers cannot be canonicalized");
      return JSON.stringify(value);
    case "string":
      return JSON.stringify(value);
    case "object": {
      if (value instanceof Date) throw new TypeError("Convert Date to ISO string before canonicalizing");
      if (Array.isArray(value)) {
        return `[${value.map((v) => (v === undefined ? "null" : canonicalize(v))).join(",")}]`;
      }
      const obj = value as Record<string, unknown>;
      const keys = Object.keys(obj)
        .filter((k) => obj[k] !== undefined)
        .sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(",")}}`;
    }
    default:
      throw new TypeError(`Unsupported type for canonical JSON: ${typeof value}`);
  }
}
