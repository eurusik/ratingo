import { Inject, Injectable } from '@nestjs/common';

import { eq } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type Person } from '@/modules/people/domain/entities/person';

import { toPerson } from '../mappers/person-read.mapper';

@Injectable()
export class PersonProfileQuery {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async execute(tmdbId: number): Promise<Person | null> {
    const row = firstOrUndefined(
      await this.db.select().from(schema.people).where(eq(schema.people.tmdbId, tmdbId)).limit(1),
    );
    return row === undefined ? null : toPerson(row);
  }
}
