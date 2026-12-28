import { customType } from 'drizzle-orm/pg-core';

// Define custom tsvector type since Drizzle ORM core doesn't support it natively yet
export const tsvector = customType<{ data: string }>({
  dataType: () => 'tsvector',
});

export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

export const jsonbText = customType<{ data: string; driverData: string }>({
  dataType: () => 'jsonb',
  toDriver: (value) => JSON.stringify(value),
});
