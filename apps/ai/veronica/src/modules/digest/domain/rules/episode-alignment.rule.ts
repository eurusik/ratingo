import { DigestBlock } from '../constants/digest-block.constants';
import { DigestLevel } from '../constants/digest-level.constants';
import type { RuleOutcome } from '../entities/digest';
import { FactUnit } from '../entities/digest';
import type { DigestThresholds } from '../entities/digest-thresholds';
import { measured } from '../entities/measured';
import type { AlignedShow, EpisodeAlignmentStats } from '../entities/snapshot';
import { factOf, itemOf, share } from './rule-helpers';

const byAttention = (a: AlignedShow, b: AlignedShow): number =>
  b.followers - a.followers || b.aired - b.paired - (a.aired - a.paired);

const describeShow = ({ title, paired, aired }: AlignedShow): string =>
  `«${title}» (${paired} з ${aired} серій)`;

export const evaluateEpisodeAlignment = (
  stats: EpisodeAlignmentStats,
  thresholds: DigestThresholds,
): RuleOutcome => {
  const limits = thresholds.episodeAlignment;
  const lowCoverage = stats.incomplete
    .filter(
      (show) =>
        show.aired >= limits.minAiredEpisodes &&
        share(show.paired, show.aired) < limits.lowCoverageRatio,
    )
    .sort(byAttention);
  if (lowCoverage.length === 0) return { items: [], facts: [] };

  const lowCoverageFact = factOf('з них мало пар серій', FactUnit.COUNT, measured(lowCoverage.length));
  const facts = [
    factOf('серіалів вирівняно з TMDB', FactUnit.COUNT, measured(stats.aligned)),
    lowCoverageFact,
  ];
  const listed = lowCoverage.slice(0, limits.listedShows).map(describeShow).join(', ');
  return {
    items: [
      itemOf(
        'episode-alignment-low-coverage',
        DigestBlock.JOBS,
        DigestLevel.NOTE,
        `Після вирівнювання серій з TMDB у ${lowCoverage.length} серіалів пар мало: ${listed}. ` +
          'Перевір, чи TMDB не нумерує серії інакше.',
        [lowCoverageFact],
      ),
    ],
    facts,
  };
};
