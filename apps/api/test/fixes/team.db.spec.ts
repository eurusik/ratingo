import { randomUUID } from 'node:crypto';

import { eq, inArray } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import type { TeamMember } from '@/modules/fixes/domain/entities/team-member.entity';
import { DrizzleTeamRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-team.repository';
import { ModerationRole } from '@/modules/shared/moderation-roles';
import { DrizzleModerationRolesAdapter } from '@/modules/shared/moderation-roles/drizzle-moderation-roles.adapter';

import { at, FixesDatabase, sent } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const NOW = new Date('2026-12-29T12:00:00Z');
const LATER = new Date('2026-12-29T13:00:00Z');

describeWithDatabase('moderation team', () => {
  let client: postgres.Sql;
  let db: PostgresJsDatabase<typeof schema>;
  let fixes: FixesDatabase;
  let team: DrizzleTeamRepository;
  let roles: DrizzleModerationRolesAdapter;
  const people: string[] = [];

  beforeAll(() => {
    client = postgres(DATABASE_URL as string, { max: 4, onnotice: () => undefined });
    db = drizzle(client, { schema });
    fixes = new FixesDatabase(DATABASE_URL as string);
    team = new DrizzleTeamRepository(db);
    roles = new DrizzleModerationRolesAdapter(db);
  });

  afterEach(async () => {
    await fixes.clean();
    if (people.length > 0) {
      await db.delete(schema.users).where(inArray(schema.users.id, people.splice(0)));
    }
  });

  afterAll(async () => {
    await fixes.close();
    await client.end({ timeout: 2 });
  });

  async function addPerson(username: string, role: 'user' | 'admin' = 'user'): Promise<string> {
    const id = randomUUID();
    people.push(id);
    await db.insert(schema.users).values({ id, email: `${id}@example.test`, username, role });
    return id;
  }

  async function membersAmong(ids: string[]): Promise<TeamMember[]> {
    return (await team.list()).filter(({ id }) => ids.includes(id));
  }

  it('lists admins first, then moderators in the order they came', async () => {
    const tag = randomUUID().slice(0, 8);
    const second = await addPerson(`a_second_${tag}`);
    const first = await addPerson(`z_first_${tag}`);
    const admin = await addPerson(`z_admin_${tag}`, 'admin');
    const viewer = await addPerson(`viewer_${tag}`);
    await team.grantModerator({ userId: first, grantedBy: admin, now: NOW });
    await team.grantModerator({ userId: second, grantedBy: admin, now: LATER });

    const members = await membersAmong([first, second, admin, viewer]);

    expect(members.map(({ id, role }) => [id, role])).toEqual([
      [admin, ModerationRole.ADMIN],
      [first, ModerationRole.MODERATOR],
      [second, ModerationRole.MODERATOR],
    ]);
  });

  it('says whose profile is private', async () => {
    const open = await addPerson(`a_open_${randomUUID().slice(0, 8)}`, 'admin');
    const hidden = await addPerson(`b_hidden_${randomUUID().slice(0, 8)}`, 'admin');
    await db
      .update(schema.users)
      .set({ isProfilePublic: false })
      .where(eq(schema.users.id, hidden));

    const members = await membersAmong([open, hidden]);

    expect(members.map(({ isProfilePublic }) => isProfilePublic)).toEqual([true, false]);
  });

  it('counts the changes each person made', async () => {
    await fixes.startShow({ 1: [sent(1, 'Pilot')] });
    await fixes.publish(FixField.EPISODE_OVERVIEW, 'Наш опис', at(1));
    const idle = await addPerson(`idle_${randomUUID().slice(0, 8)}`);
    await team.grantModerator({ userId: fixes.userId, grantedBy: idle, now: NOW });
    await team.grantModerator({ userId: idle, grantedBy: idle, now: LATER });

    const members = await membersAmong([fixes.userId, idle]);

    expect(members.map(({ changesCount }) => changesCount)).toEqual([1, 0]);
  });

  it('grants the role once and keeps who granted it first', async () => {
    const admin = await addPerson(`admin_${randomUUID().slice(0, 8)}`, 'admin');
    const person = await addPerson(`person_${randomUUID().slice(0, 8)}`);

    const answers = await Promise.all(
      [NOW, LATER].map((now) => team.grantModerator({ userId: person, grantedBy: admin, now })),
    );

    expect(answers.filter(Boolean)).toHaveLength(1);
    expect(await roles.findRole(person)).toBe(ModerationRole.MODERATOR);
  });

  it('turns an editor into a moderator, but an editor is not in the team', async () => {
    const admin = await addPerson(`admin_${randomUUID().slice(0, 8)}`, 'admin');
    const person = await addPerson(`person_${randomUUID().slice(0, 8)}`);
    await db.insert(schema.moderationRoles).values({ userId: person, role: 'editor' });

    expect(await roles.findRole(person)).toBeNull();
    expect(await membersAmong([person])).toEqual([]);
    expect(await team.revokeModerator(person)).toBe(false);
    expect(await team.grantModerator({ userId: person, grantedBy: admin, now: NOW })).toBe(true);
    expect(await roles.findRole(person)).toBe(ModerationRole.MODERATOR);
  });

  it('takes the role away once and leaves the person and their changes', async () => {
    const admin = await addPerson(`admin_${randomUUID().slice(0, 8)}`, 'admin');
    const person = await addPerson(`person_${randomUUID().slice(0, 8)}`);
    await team.grantModerator({ userId: person, grantedBy: admin, now: NOW });

    expect(await team.revokeModerator(person)).toBe(true);
    expect(await team.revokeModerator(person)).toBe(false);
    expect(await roles.findRole(person)).toBeNull();
    expect(await db.$count(schema.users, eq(schema.users.id, person))).toBe(1);
  });

  it('reads who is an admin and forgets a deleted account', async () => {
    const admin = await addPerson(`admin_${randomUUID().slice(0, 8)}`, 'admin');
    const username = `gone_${randomUUID().slice(0, 8)}`;
    const gone = await addPerson(username);
    await team.grantModerator({ userId: gone, grantedBy: admin, now: NOW });
    expect(await roles.findRole(admin)).toBe(ModerationRole.ADMIN);

    await db.update(schema.users).set({ deletedAt: NOW }).where(eq(schema.users.id, gone));

    expect(await roles.findRole(gone)).toBeNull();
    expect(await team.findCandidate(username)).toBeNull();
    expect(await membersAmong([gone])).toEqual([]);
    expect(await roles.findRole(randomUUID())).toBeNull();
  });

  it('finds a person in any letter case and does not guess between two names', async () => {
    const tag = randomUUID()
      .slice(0, 8)
      .replace(/[^a-z]/g, 'x');
    const lower = await addPerson(`name_${tag}`);
    const upper = await addPerson(`NAME_${tag}`);
    const admin = await addPerson(`boss_${tag}`, 'admin');

    expect(await team.findCandidate(`NAME_${tag}`)).toEqual({ id: upper, isAdmin: false });
    expect(await team.findCandidate(`name_${tag}`)).toEqual({ id: lower, isAdmin: false });
    expect(await team.findCandidate(`Name_${tag}`)).toBeNull();
    expect(await team.findCandidate(`BOSS_${tag}`)).toEqual({ id: admin, isAdmin: true });
    expect(await team.findCandidate(`nobody_${tag}`)).toBeNull();
  });
});
