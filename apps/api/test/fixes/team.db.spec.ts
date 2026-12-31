import { randomUUID } from 'node:crypto';

import { eq, inArray } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as postgres from 'postgres';

import * as schema from '@/database/schema';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import { RoleAction, type RoleEvent } from '@/modules/fixes/domain/entities/role-event.entity';
import type { TeamMember } from '@/modules/fixes/domain/entities/team-member.entity';
import { DrizzleTeamRepository } from '@/modules/fixes/infrastructure/repositories/drizzle-team.repository';
import { MODERATION_NEWS_SINCE, ModerationRole } from '@/modules/shared/moderation-roles';
import { DrizzleModerationRolesAdapter } from '@/modules/shared/moderation-roles/drizzle-moderation-roles.adapter';

import { at, FixesDatabase, sent } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;
const NOW = new Date('2026-12-29T12:00:00Z');
const LATER = new Date('2026-12-29T13:00:00Z');
const AFTER_NEWS = new Date(MODERATION_NEWS_SINCE.getTime() + 60_000);
const BEFORE_NEWS = new Date(MODERATION_NEWS_SINCE.getTime() - 60_000);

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
    await db.delete(schema.moderationRoleEvents);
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
    expect(await team.revokeModerator({ userId: person, revokedBy: admin, now: LATER })).toBe(
      false,
    );
    expect(await team.grantModerator({ userId: person, grantedBy: admin, now: NOW })).toBe(true);
    expect(await roles.findRole(person)).toBe(ModerationRole.MODERATOR);
  });

  it('takes the role away once and leaves the person and their changes', async () => {
    const admin = await addPerson(`admin_${randomUUID().slice(0, 8)}`, 'admin');
    const person = await addPerson(`person_${randomUUID().slice(0, 8)}`);
    await team.grantModerator({ userId: person, grantedBy: admin, now: NOW });

    expect(await team.revokeModerator({ userId: person, revokedBy: admin, now: LATER })).toBe(true);
    expect(await team.revokeModerator({ userId: person, revokedBy: admin, now: LATER })).toBe(
      false,
    );
    expect(await roles.findRole(person)).toBeNull();
    expect(await db.$count(schema.users, eq(schema.users.id, person))).toBe(1);
  });

  describe('the welcome', () => {
    async function appoint(): Promise<{ admin: string; adminName: string; person: string }> {
      const adminName = `admin_${randomUUID().slice(0, 8)}`;
      const admin = await addPerson(adminName, 'admin');
      const person = await addPerson(`person_${randomUUID().slice(0, 8)}`);
      await team.grantModerator({ userId: person, grantedBy: admin, now: NOW });
      return { admin, adminName, person };
    }

    it('greets a new moderator until it is seen, and again after a new grant', async () => {
      const { admin, adminName, person } = await appoint();
      const greeted = {
        role: ModerationRole.MODERATOR,
        welcome: { grantedBy: adminName },
        hasNews: false,
      };
      const settled = { role: ModerationRole.MODERATOR, welcome: null, hasNews: false };
      expect(await roles.findAccess(person)).toEqual(greeted);

      await team.markWelcomeSeen(person, AFTER_NEWS);
      await team.markWelcomeSeen(person, AFTER_NEWS);
      expect(await roles.findAccess(person)).toEqual(settled);
      await team.grantModerator({ userId: person, grantedBy: admin, now: LATER });
      expect(await roles.findAccess(person)).toEqual(settled);

      await team.revokeModerator({ userId: person, revokedBy: admin, now: LATER });
      expect(await roles.findAccess(person)).toEqual({ role: null, welcome: null, hasNews: false });
      await team.grantModerator({ userId: person, grantedBy: admin, now: LATER });
      expect(await roles.findAccess(person)).toEqual(greeted);
    });

    it('tells a moderator who was welcomed before about the news, once', async () => {
      const { person } = await appoint();
      await team.markWelcomeSeen(person, BEFORE_NEWS);
      expect(await roles.findAccess(person)).toEqual({
        role: ModerationRole.MODERATOR,
        welcome: null,
        hasNews: true,
      });

      await team.markWelcomeSeen(person, AFTER_NEWS);
      expect(await roles.findAccess(person)).toMatchObject({ welcome: null, hasNews: false });
    });

    it('does not name an admin whose account is deleted', async () => {
      const { admin, person } = await appoint();
      const nameless = {
        role: ModerationRole.MODERATOR,
        welcome: { grantedBy: null },
        hasNews: false,
      };

      await db.update(schema.users).set({ deletedAt: NOW }).where(eq(schema.users.id, admin));
      expect(await roles.findAccess(person)).toEqual(nameless);

      await db.delete(schema.users).where(eq(schema.users.id, admin));
      expect(await roles.findAccess(person)).toEqual(nameless);
    });

    it('is not for a person who became an admin', async () => {
      const { person } = await appoint();
      await db.update(schema.users).set({ role: 'admin' }).where(eq(schema.users.id, person));

      expect(await roles.findAccess(person)).toEqual({
        role: ModerationRole.ADMIN,
        welcome: null,
        hasNews: false,
      });
    });
  });

  it('reads who is an admin and forgets a deleted account', async () => {
    const admin = await addPerson(`admin_${randomUUID().slice(0, 8)}`, 'admin');
    const username = `gone_${randomUUID().slice(0, 8)}`;
    const gone = await addPerson(username);
    await team.grantModerator({ userId: gone, grantedBy: admin, now: NOW });
    expect(await roles.findRole(admin)).toBe(ModerationRole.ADMIN);

    await db.update(schema.users).set({ deletedAt: NOW }).where(eq(schema.users.id, gone));

    expect(await roles.findRole(gone)).toBeNull();
    expect(await team.findAccount(gone)).toBeNull();
    expect(await team.searchCandidates(username, 10)).toEqual([]);
    expect(await membersAmong([gone])).toEqual([]);
    expect(await roles.findRole(randomUUID())).toBeNull();
  });

  it('tells an admin from other people', async () => {
    const admin = await addPerson(`admin_${randomUUID().slice(0, 8)}`, 'admin');
    const person = await addPerson(`person_${randomUUID().slice(0, 8)}`);

    expect(await team.findAccount(admin)).toEqual({ isAdmin: true });
    expect(await team.findAccount(person)).toEqual({ isAdmin: false });
    expect(await team.findAccount(randomUUID())).toBeNull();
  });

  describe('the search', () => {
    const tag = randomUUID()
      .replace(/[^a-f]/g, 'x')
      .slice(0, 10);

    const namesFound = async (name: string, limit = 10): Promise<string[]> =>
      (await team.searchCandidates(name, limit)).map(({ username }) => username);

    it('puts the exact name first, then names that start with it, then the rest', async () => {
      await addPerson(`a_${tag}`);
      await addPerson(`${tag}_b`);
      await addPerson(tag.toUpperCase());
      await addPerson(tag);
      await addPerson(`${tag}_a`);

      const all = [tag, tag.toUpperCase(), `${tag}_a`, `${tag}_b`, `a_${tag}`];
      expect(await namesFound(tag)).toEqual(all);
      expect(await namesFound(tag, 2)).toEqual(all.slice(0, 2));
      expect((await namesFound(tag.toUpperCase())).at(0)).toBe(tag.toUpperCase());
    });

    it('finds Ukrainian names in any letter case', async () => {
      await addPerson(`Їжак_${tag}`);
      expect(await namesFound(`їЖАК_${tag}`)).toEqual([`Їжак_${tag}`]);
    });

    it('reads special characters as they are', async () => {
      await addPerson(`one_${tag}`);
      await addPerson(`oneX${tag}`);
      expect(await namesFound(`one_${tag}`)).toEqual([`one_${tag}`]);
      expect(await namesFound(`one%${tag}`)).toEqual([]);
      expect(await namesFound(`one\\${tag}`)).toEqual([]);
    });

    it('says who is in the team, since when a person is here and how much they wrote', async () => {
      const admin = await addPerson(`${tag}_1`, 'admin');
      const moderator = await addPerson(`${tag}_2`);
      const editor = await addPerson(`${tag}_3`);
      await team.grantModerator({ userId: moderator, grantedBy: admin, now: NOW });
      await db.insert(schema.moderationRoles).values({ userId: editor, role: 'editor' });
      await db.update(schema.users).set({ createdAt: NOW }).where(eq(schema.users.id, editor));
      await fixes.startShow({ 1: [sent(1, 'Pilot')] });
      const review = { userId: editor, mediaItemId: fixes.mediaItemId, content: 'Ок', rating: 80 };
      await db.insert(schema.reviews).values([review, { ...review, isDeleted: true }]);

      const people = await team.searchCandidates(tag, 10);

      expect(people.map(({ id, role, reviewsCount }) => [id, role, reviewsCount])).toEqual([
        [admin, ModerationRole.ADMIN, 0],
        [moderator, ModerationRole.MODERATOR, 0],
        [editor, null, 1],
      ]);
      expect(people.at(2)?.registeredAt).toEqual(NOW);
      expect(Object.keys(people[0])).not.toContain('email');
    });
  });

  describe('the history', () => {
    async function historyOf(username: string): Promise<RoleEvent[]> {
      return (await team.listRoleEvents(100)).filter(({ person }) => person?.username === username);
    }

    it('keeps every grant and every removal once, the newest first', async () => {
      const adminName = `admin_${randomUUID().slice(0, 8)}`;
      const personName = `person_${randomUUID().slice(0, 8)}`;
      const admin = await addPerson(adminName, 'admin');
      const person = await addPerson(personName);
      const revocation = { userId: person, revokedBy: admin, now: LATER };

      await team.revokeModerator(revocation);
      await team.grantModerator({ userId: person, grantedBy: admin, now: NOW });
      await team.grantModerator({ userId: person, grantedBy: admin, now: NOW });
      await team.revokeModerator(revocation);
      await team.revokeModerator(revocation);

      const people = { person: { username: personName }, actor: { username: adminName } };
      expect(await historyOf(personName)).toEqual([
        { id: expect.any(String), action: RoleAction.REVOKED, ...people, createdAt: LATER },
        { id: expect.any(String), action: RoleAction.GRANTED, ...people, createdAt: NOW },
      ]);
      expect(await team.listRoleEvents(1)).toHaveLength(1);
    });

    it('stays without names when the accounts are deleted', async () => {
      const personName = `person_${randomUUID().slice(0, 8)}`;
      const admin = await addPerson(`admin_${randomUUID().slice(0, 8)}`, 'admin');
      const person = await addPerson(personName);
      await team.grantModerator({ userId: person, grantedBy: admin, now: NOW });
      const id = (await historyOf(personName)).at(0)?.id;
      const event = async () => (await team.listRoleEvents(100)).find((row) => row.id === id);

      await db.update(schema.users).set({ deletedAt: NOW }).where(eq(schema.users.id, admin));
      expect(await event()).toMatchObject({ person: { username: personName }, actor: null });

      await db.delete(schema.users).where(inArray(schema.users.id, [admin, person]));
      expect(await event()).toMatchObject({ person: null, actor: null });
    });
  });
});
