import {
  PEOPLE_DOCS_READ_MODE,
  PERSON_DOC_SHADOW_MAX_RUNNING,
  PERSON_DOC_SHADOW_SURFACE,
  type PeopleDocsReadMode,
} from '@/modules/people/domain/constants/person-document.constants';
import {
  peopleDocsSettingsOf,
  RecordingPersonDocumentMetrics,
} from '@/modules/people/testing/person-document-fakes.testing';

import { PersonDocShadowService } from './person-doc-shadow.service';

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('PersonDocShadowService', () => {
  const run = (fromDocument: () => Promise<Record<string, unknown> | null>) => ({
    surface: PERSON_DOC_SHADOW_SURFACE.PAGE,
    tmdbId: 1,
    fromRows: { a: 1 },
    fromDocument,
  });

  const serviceWith = (
    random: number,
    readMode: PeopleDocsReadMode = PEOPLE_DOCS_READ_MODE.SHADOW,
  ) => {
    const metrics = new RecordingPersonDocumentMetrics();
    const service = new PersonDocShadowService(
      peopleDocsSettingsOf({ readMode, shadowSample: 0.5 }),
      metrics,
      () => random,
    );
    return { service, metrics };
  };

  it('compares only the sampled share of reads, and only in shadow mode', async () => {
    const fromDocument = jest.fn().mockResolvedValue({ a: 1 });

    serviceWith(0.7).service.compareInBackground(run(fromDocument));
    serviceWith(0.1, PEOPLE_DOCS_READ_MODE.ON).service.compareInBackground(run(fromDocument));
    const sampled = serviceWith(0.1);
    sampled.service.compareInBackground(run(fromDocument));
    await flush();

    expect(fromDocument).toHaveBeenCalledTimes(1);
    expect(sampled.metrics.shadow).toEqual(['page:match']);
  });

  it('counts a failed document read without letting it escape', async () => {
    const { service, metrics } = serviceWith(0);

    service.compareInBackground(run(() => Promise.reject(new Error('db down'))));
    await flush();

    expect(metrics.shadow).toEqual(['page:failed']);
  });

  it('skips comparisons while too many are still running', async () => {
    const { service } = serviceWith(0);
    let release: () => void = () => undefined;
    const held = new Promise<null>((resolve) => {
      release = () => resolve(null);
    });
    const fromDocument = jest.fn(() => held);

    for (let index = 0; index < PERSON_DOC_SHADOW_MAX_RUNNING + 2; index += 1) {
      service.compareInBackground(run(fromDocument));
    }
    release();
    await flush();

    expect(fromDocument).toHaveBeenCalledTimes(PERSON_DOC_SHADOW_MAX_RUNNING);
  });
});
