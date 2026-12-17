export interface ShadowMismatch {
  field: string;
  path: string;
}

export function firstShadowMismatch(
  expected: Readonly<Record<string, unknown>>,
  actual: Readonly<Record<string, unknown>>,
): ShadowMismatch | null {
  for (const field of Object.keys(expected)) {
    const path = differingPath(expected[field], actual[field], field);
    if (path !== null) {
      return { field, path };
    }
  }
  return null;
}

function differingPath(expected: unknown, actual: unknown, path: string): string | null {
  if (isDate(expected) || isDate(actual)) {
    return timeOf(expected) === timeOf(actual) ? null : path;
  }
  if (Array.isArray(expected) || Array.isArray(actual)) {
    return differingArrayPath(expected, actual, path);
  }
  if (isRecord(expected) && isRecord(actual)) {
    return differingRecordPath(expected, actual, path);
  }
  return Object.is(expected, actual) ? null : path;
}

function differingArrayPath(expected: unknown, actual: unknown, path: string): string | null {
  if (!Array.isArray(expected) || !Array.isArray(actual)) {
    return path;
  }
  const length = Math.max(expected.length, actual.length);
  for (let index = 0; index < length; index += 1) {
    const differing = differingPath(expected[index], actual[index], `${path}[${index}]`);
    if (differing !== null) {
      return differing;
    }
  }
  return null;
}

function differingRecordPath(
  expected: Record<string, unknown>,
  actual: Record<string, unknown>,
  path: string,
): string | null {
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  for (const key of keys) {
    const differing = differingPath(expected[key], actual[key], `${path}.${key}`);
    if (differing !== null) {
      return differing;
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isDate(value: unknown): value is Date {
  return Object.prototype.toString.call(value) === '[object Date]';
}

function timeOf(value: unknown): number | null {
  return isDate(value) ? value.getTime() : null;
}
