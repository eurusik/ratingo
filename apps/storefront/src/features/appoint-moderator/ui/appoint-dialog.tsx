'use client';

import type { ReactNode } from 'react';
import { Check, TriangleAlert, X } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import type { TeamCandidate } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useClientNow } from '@/shared/lib';
import { ResponsiveDialog, Reveal, SheetAction } from '@/shared/ui';
import { candidateDetails, reviewsText, youngAccountAge } from '../model/candidate-copy';
import { useCandidate, type AppointedPerson } from '../model/candidates';
import { useAppointModerator } from '../model/use-appoint-moderator';
import { PersonRow, PersonRowSkeleton } from './person-row';

function Right({ isAllowed, children }: { isAllowed: boolean; children: ReactNode }) {
  const Icon = isAllowed ? Check : X;
  return (
    <li className={cn('flex gap-2.5 text-[15px] leading-snug', !isAllowed && 'text-muted')}>
      <Icon
        aria-hidden
        strokeWidth={2.5}
        className={cn('mt-px size-4.5 shrink-0', isAllowed && 'text-success')}
      />
      {children}
    </li>
  );
}

function Candidate({ candidate }: { candidate: TeamCandidate }) {
  const { dict, locale } = useTranslation();
  const age = youngAccountAge(candidate, useClientNow(), locale);

  return (
    <Reveal className="flex flex-col gap-4">
      <div className="flex items-center gap-3.5">
        <PersonRow
          person={candidate}
          details={
            age ? reviewsText(candidate, dict, locale) : candidateDetails(candidate, dict, locale)
          }
        />
      </div>
      {age ? (
        <p className="flex gap-2.5 text-[15px] leading-snug text-warning-soft-foreground">
          <TriangleAlert aria-hidden className="mt-0.5 size-4.5 shrink-0" />
          {interpolate(dict.appointModerator.confirm.young, { when: age })}
        </p>
      ) : null}
    </Reveal>
  );
}

export interface AppointDialogProps {
  person: AppointedPerson;
  known?: TeamCandidate;
  isOpen: boolean;
  onClose: () => void;
  onAppointed: () => void;
}

export function AppointDialog({ person, known, isOpen, onClose, onAppointed }: AppointDialogProps) {
  const { dict } = useTranslation();
  const { confirm: copy, action } = dict.appointModerator;
  const candidate = useCandidate(person, known);
  const appointing = useAppointModerator(person, onAppointed);
  const isUnknown = candidate.isError;
  const problem = isUnknown ? 'loadFailed' : appointing.problem;
  const canTryAgain = problem === 'loadFailed' || problem === 'failed';

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open && !appointing.isPending) onClose();
      }}
      title={interpolate(copy.title, { name: person.username })}
      footer={
        <div className="flex w-full flex-col gap-3">
          <p role="alert" className="text-center text-sm text-danger empty:hidden">
            {problem ? copy[problem] : null}
          </p>
          <SheetAction
            isDisabled={!candidate.data && !isUnknown}
            isPending={appointing.isPending || (isUnknown && candidate.isFetching)}
            onPress={isUnknown ? () => void candidate.refetch() : appointing.send}
          >
            {canTryAgain ? dict.common.retry : action}
          </SheetAction>
        </div>
      }
    >
      <div className="flex flex-col gap-4 text-foreground">
        {candidate.data ? <Candidate candidate={candidate.data} /> : null}
        {!candidate.data && !isUnknown ? (
          <div role="status" aria-label={dict.common.loading} className="flex items-center gap-3.5">
            <PersonRowSkeleton />
          </div>
        ) : null}
        <ul className="flex flex-col gap-2.5">
          <Right isAllowed>{copy.canEdit}</Right>
          <Right isAllowed>{copy.canRevert}</Right>
          <Right isAllowed={false}>{copy.cannotAppoint}</Right>
        </ul>
        <p className="text-sm leading-snug text-muted">
          {interpolate(copy.next, { name: person.username })}
        </p>
      </div>
    </ResponsiveDialog>
  );
}
