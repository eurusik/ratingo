'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import type { TeamCandidate } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useClientNow } from '@/shared/lib';
import { ListSearch, ResponsiveDialog, Reveal, RowStatus, SectionError } from '@/shared/ui';
import { candidateDetails, youngAccountAge } from '../model/candidate-copy';
import { useCandidates } from '../model/candidates';
import { AppointDialog } from './appoint-dialog';
import { PersonRow, PersonRowSkeleton } from './person-row';

const ROW = 'flex min-h-17 w-full items-center gap-3.5 py-2.5 text-start';

const SKELETON_ROWS = 3;

const LIST = 'flex flex-col divide-y divide-separator';

interface CandidateRowProps {
  candidate: TeamCandidate;
  onPick: (candidate: TeamCandidate) => void;
}

function CandidateRow({ candidate, onPick }: CandidateRowProps) {
  const { dict, locale } = useTranslation();
  const { person: copy, roles } = dict.appointModerator;
  const age = youngAccountAge(candidate, useClientNow(), locale);
  const row = (
    <PersonRow
      person={candidate}
      details={
        age ? interpolate(copy.young, { when: age }) : candidateDetails(candidate, dict, locale)
      }
      isWarning={age !== undefined && !candidate.role}
    />
  );

  if (candidate.role) {
    return (
      <div className={ROW}>
        {row}
        <RowStatus>{roles[candidate.role]}</RowStatus>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onPick(candidate)}
      className={cn(
        ROW,
        'cursor-pointer rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-focus md:focus-visible:-outline-offset-2 md:-mx-3 md:w-[calc(100%+1.5rem)] md:px-3 md:transition-colors md:hover:bg-foreground/10 motion-reduce:transition-none',
      )}
    >
      {row}
      <ChevronRight aria-hidden className="size-[18px] shrink-0 text-muted" />
    </button>
  );
}

function CandidatesSkeleton() {
  const { dict } = useTranslation();
  return (
    <ul role="status" aria-label={dict.common.loading} className={LIST}>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <li key={index} aria-hidden className={ROW}>
          <PersonRowSkeleton />
        </li>
      ))}
    </ul>
  );
}

function Candidates({ typed, onPick }: { typed: string; onPick: CandidateRowProps['onPick'] }) {
  const { dict } = useTranslation();
  const copy = dict.appointModerator.search;
  const { canSearch, people, hasFailed, isOutdated, isRetrying, retry } = useCandidates(typed);

  if (!canSearch) return <p className="px-1 text-sm leading-snug text-muted">{copy.hint}</p>;
  if (hasFailed)
    return <SectionError title={copy.failed} onRetry={retry} isRetrying={isRetrying} />;
  if (!people || (isOutdated && people.length === 0)) return <CandidatesSkeleton />;
  return (
    <Reveal
      className={cn('transition-opacity motion-reduce:transition-none', isOutdated && 'opacity-60')}
    >
      {people.length === 0 ? (
        <div role="status" className="flex flex-col gap-1 px-1 pt-2">
          <p className="text-base font-bold">{copy.notFound}</p>
          <p className="text-sm leading-snug text-muted">{copy.notFoundText}</p>
        </div>
      ) : (
        <ul className={LIST}>
          {people.map((candidate) => (
            <li key={candidate.id}>
              <CandidateRow candidate={candidate} onPick={onPick} />
            </li>
          ))}
        </ul>
      )}
    </Reveal>
  );
}

interface AddModeratorDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AddModeratorDialog({ isOpen, onClose }: AddModeratorDialogProps) {
  const { dict } = useTranslation();
  const copy = dict.appointModerator.search;
  const [typed, setTyped] = useState('');
  const [picked, setPicked] = useState<TeamCandidate>();
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <>
      <ResponsiveDialog
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={copy.open}
        description={copy.text}
      >
        <div className="flex min-h-88 flex-col gap-3 text-foreground">
          <ListSearch
            label={copy.label}
            placeholder={copy.placeholder}
            value={typed}
            onChange={setTyped}
            variant="secondary"
            autoFocus
          />
          <Candidates
            typed={typed}
            onPick={(candidate) => {
              setPicked(candidate);
              setIsConfirming(true);
            }}
          />
        </div>
      </ResponsiveDialog>
      {picked ? (
        <AppointDialog
          key={picked.id}
          person={picked}
          known={picked}
          isOpen={isOpen && isConfirming}
          onClose={() => setIsConfirming(false)}
          onAppointed={() => {
            setIsConfirming(false);
            onClose();
          }}
        />
      ) : null}
    </>
  );
}
