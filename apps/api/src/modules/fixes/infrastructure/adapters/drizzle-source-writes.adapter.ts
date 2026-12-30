import { Inject, Injectable, Logger } from '@nestjs/common';
import { type ConfigType } from '@nestjs/config';

import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import fixesConfig from '@/config/fixes.config';
import { DATABASE_CONNECTION } from '@/database/database.module';
import type * as schema from '@/database/schema';
import { OverrideState, RevisionOrigin } from '@/modules/fixes/domain/constants/override.constants';
import type {
  EpisodeListing,
  SourceEpisode,
} from '@/modules/fixes/domain/entities/episode-anchor.entity';
import type { OverrideRevision } from '@/modules/fixes/domain/entities/override-revision.entity';
import type { StoredOverride } from '@/modules/fixes/domain/entities/stored-override.entity';
import type { TitleIdentity } from '@/modules/fixes/domain/entities/title-identity.entity';
import { listEpisodesAfterWrite } from '@/modules/fixes/domain/policies/episode-anchor.policy';
import { divertEpisodeTexts } from '@/modules/fixes/domain/policies/episode-text-update.policy';
import { planOpenFixRelocation } from '@/modules/fixes/domain/policies/open-fix-relocation.policy';
import {
  putBackOurTexts,
  takeOffOurTexts,
  type SettledWrite,
} from '@/modules/fixes/domain/policies/source-write.policy';
import {
  type IOverrideMetrics,
  OVERRIDE_METRICS_PORT,
} from '@/modules/fixes/domain/ports/override-metrics.port';
import {
  type ITitleResyncPort,
  TITLE_RESYNC_PORT,
} from '@/modules/fixes/domain/ports/title-resync.port';
import { toAirDay } from '@/modules/fixes/domain/utils/air-day';
import { toTargetKey } from '@/modules/fixes/domain/utils/target-key';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import {
  type EpisodeTextChange,
  type SourceWritesPort,
  type TitleWrite,
  type WrittenSeasons,
} from '@/modules/shared/contracts';

import { readCatalogTexts, writeCatalogTexts } from '../stores/catalog-texts.store';
import { readEpisodesByIds, type EpisodeRow } from '../stores/episodes.store';
import { loadOpenEpisodeFixes, saveOpenFixDecisions } from '../stores/open-fixes.store';
import { loadOverrides, loadTrailerOverrides, saveOverrides } from '../stores/overrides.store';
import { insertRevisions } from '../stores/revisions.store';
import { findEditedTitle, findTitlesOfEpisodes, type EditedTitle } from '../stores/titles.store';
import { putBackOurTrailers, takeOffOurTrailers } from '../stores/trailers.store';
import { lockTitle, type FixesTransaction } from '../stores/transaction';

type EpisodeTextRow = Pick<EpisodeRow, 'title' | 'overview'>;

function toListing(
  { episodes, completeSeasons, onlySeasonsLeft }: WrittenSeasons,
  before: readonly SourceEpisode[],
  after: readonly SourceEpisode[],
): EpisodeListing {
  const isRemoved = (seasonNumber: number) =>
    onlySeasonsLeft !== null && !onlySeasonsLeft.includes(seasonNumber);
  const removedSeasons = after.map(({ seasonNumber }) => seasonNumber).filter(isRemoved);
  const sent = episodes.map(({ airDate, ...episode }) => ({
    ...episode,
    airDay: toAirDay(airDate),
  }));
  return {
    previousEpisodes: before,
    episodes: listEpisodesAfterWrite(after, { episodes: sent, completeSeasons, removedSeasons }),
  };
}

function isUntouched(row: EpisodeTextRow, { previous }: EpisodeTextChange): boolean {
  return row.title === previous.title && row.overview === previous.overview;
}

function groupByEpisode(overrides: readonly StoredOverride[]): Map<string, StoredOverride[]> {
  const groups = new Map<string, StoredOverride[]>();
  for (const override of overrides) {
    const key = toTargetKey(override.mediaItemId, override.address);
    groups.set(key, [...(groups.get(key) ?? []), override]);
  }
  return groups;
}

function isDetached({ origin }: OverrideRevision): boolean {
  return origin === RevisionOrigin.DETACH;
}

interface WriteReport {
  mediaItemId: string;
  driftedIds: string[];
  settled: SettledWrite;
}

interface EpisodeUpdates<Change> {
  changes: Change[];
  overrides: StoredOverride[];
  sourceChangedIds: string[];
}

@Injectable()
export class DrizzleSourceWritesAdapter implements SourceWritesPort {
  private readonly logger = new Logger(DrizzleSourceWritesAdapter.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    @Inject(fixesConfig.KEY)
    private readonly config: ConfigType<typeof fixesConfig>,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    @Inject(OVERRIDE_METRICS_PORT)
    private readonly metrics: IOverrideMetrics,
    @Inject(TITLE_RESYNC_PORT)
    private readonly resync: ITitleResyncPort,
  ) {}

  async writeTitle<Result>(
    title: TitleWrite,
    write: (tx: unknown) => Promise<Result>,
  ): Promise<Result> {
    const { result, report } = await this.db.transaction(async (tx) => {
      await lockTitle(tx, title);
      const edited = this.config.keepsOurTexts ? await findEditedTitle(tx, title) : null;
      return edited === null
        ? { result: await write(tx), report: null }
        : this.writeEditedTitle(tx, { edited, seasons: title.seasons, write });
    });
    if (report !== null) await this.announce(title, report);
    return result;
  }

  private async writeEditedTitle<Result>(
    tx: FixesTransaction,
    {
      edited: { mediaItemId, hasOpenFixes },
      seasons,
      write,
    }: {
      edited: EditedTitle;
      seasons: WrittenSeasons | null;
      write: (tx: unknown) => Promise<Result>;
    },
  ): Promise<{ result: Result; report: WriteReport }> {
    const withEpisodes = seasons !== null;
    const stored = await loadOverrides(tx, mediaItemId);
    const overrides = stored.filter(({ address }) => address === null || withEpisodes);
    const before = await readCatalogTexts(tx, mediaItemId, { withEpisodes });
    const takenOff = takeOffOurTexts(overrides, before.texts);
    await writeCatalogTexts(tx, mediaItemId, takenOff.written);
    const hasTrailers = (await loadTrailerOverrides(tx, mediaItemId)).length > 0;
    if (hasTrailers) await takeOffOurTrailers(tx, mediaItemId);

    const result = await write(tx);

    const after = await readCatalogTexts(tx, mediaItemId, { withEpisodes });
    const listing = seasons && toListing(seasons, before.episodes, after.episodes);
    const now = this.clock.now();
    const settled = putBackOurTexts({
      overrides: takenOff.overrides,
      before: takenOff.texts,
      after: after.texts,
      listing,
      now,
    });
    await saveOverrides(tx, settled.overrides, now);
    await insertRevisions(tx, settled.revisions);
    await writeCatalogTexts(tx, mediaItemId, settled.written);
    if (hasTrailers) await putBackOurTrailers(tx, mediaItemId, now);
    if (hasOpenFixes && listing) {
      const openFixes = await loadOpenEpisodeFixes(tx, mediaItemId);
      await saveOpenFixDecisions(tx, mediaItemId, planOpenFixRelocation(openFixes, listing));
    }
    return { result, report: { mediaItemId, driftedIds: takenOff.driftedIds, settled } };
  }

  async writeEpisodeChanges<Change extends EpisodeTextChange, Result>(
    changes: readonly Change[],
    write: (tx: unknown, changes: readonly Change[]) => Promise<Result>,
  ): Promise<Result> {
    const { result, sourceChangedIds } = await this.db.transaction(async (tx) => {
      const titles = await findTitlesOfEpisodes(
        tx,
        changes.map(({ id }) => id),
      );
      for (const title of titles) await lockTitle(tx, title);
      const updates = this.config.keepsOurTexts
        ? await this.divertChanges(tx, changes, titles)
        : { changes: [...changes], overrides: [], sourceChangedIds: [] };
      const written = await write(tx, updates.changes);
      await saveOverrides(tx, updates.overrides, this.clock.now());
      return { result: written, sourceChangedIds: updates.sourceChangedIds };
    });
    this.reportSourceChanges(sourceChangedIds);
    return result;
  }

  private async divertChanges<Change extends EpisodeTextChange>(
    tx: FixesTransaction,
    changes: readonly Change[],
    titles: readonly { mediaItemId: string }[],
  ): Promise<EpisodeUpdates<Change>> {
    const overrides: StoredOverride[] = [];
    for (const { mediaItemId } of titles) overrides.push(...(await loadOverrides(tx, mediaItemId)));
    const active = overrides.filter(
      ({ state, address }) => state === OverrideState.ACTIVE && address !== null,
    );
    const updates: EpisodeUpdates<Change> = { changes: [], overrides: [], sourceChangedIds: [] };
    if (active.length === 0) return { ...updates, changes: [...changes] };

    const rows = await readEpisodesByIds(
      tx,
      changes.map(({ id }) => id),
    );
    const byId = new Map(rows.map((row) => [row.id, row]));
    const byEpisode = groupByEpisode(active);
    const now = this.clock.now();
    for (const change of changes) {
      const row = byId.get(change.id);
      const ofEpisode = row && byEpisode.get(toTargetKey(row.mediaItemId, row.address));
      if (!ofEpisode || !isUntouched(row, change)) {
        updates.changes.push(change);
        continue;
      }
      const diverted = divertEpisodeTexts(change, ofEpisode, now);
      updates.changes.push({ ...change, next: { ...change.next, ...diverted.next } });
      updates.overrides.push(...diverted.overrides);
      updates.sourceChangedIds.push(...diverted.sourceChangedIds);
    }
    return updates;
  }

  private async announce(title: TitleIdentity, report: WriteReport): Promise<void> {
    const { mediaItemId, driftedIds, settled } = report;
    if (driftedIds.length > 0) {
      this.metrics.recordDrift(driftedIds.length);
      this.logger.warn({
        message: 'overrides.drift_healed',
        mediaItemId,
        overrideIds: driftedIds,
      });
    }
    this.reportSourceChanges(settled.sourceChangedIds);
    this.reportMoves('overrides.detached', mediaItemId, settled.revisions.filter(isDetached));
    this.reportMoves(
      'overrides.relocated',
      mediaItemId,
      settled.revisions.filter((revision) => !isDetached(revision)),
    );
    if (settled.hasFreedPlaces) await this.resync.requestResync(title);
  }

  private reportMoves(
    message: string,
    mediaItemId: string,
    revisions: readonly OverrideRevision[],
  ): void {
    if (revisions.length === 0) return;
    const overrideIds = revisions.map(({ overrideId }) => overrideId);
    this.logger.log({ message, mediaItemId, overrideIds });
  }

  private reportSourceChanges(overrideIds: readonly string[]): void {
    if (overrideIds.length === 0) return;
    this.logger.log({ message: 'overrides.source_changed', overrideIds });
  }
}
