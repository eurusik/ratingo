'use client';

import { useMemo } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { useRememberedState, useRevealedRows } from '@/shared/lib';
import { FOLD_FRAME, Fold } from '@/shared/ui';
import type { CreditSection, FoldGroup } from '../model/credit-groups';
import type { CreditRow } from '../model/credit-rows';
import { CreditList, CreditShowMore, PagedCreditList } from './credit-list';

interface SectionedRow {
  row: CreditRow;
  sectionId: string;
}

function shownSections(sections: readonly CreditSection[], shown: readonly SectionedRow[]) {
  return sections
    .map((section) => ({
      ...section,
      rows: shown.filter((item) => item.sectionId === section.id).map((item) => item.row),
    }))
    .filter((section) => section.rows.length > 0);
}

function DepartmentSections({ group }: { group: FoldGroup }) {
  const rows = useMemo(
    () =>
      group.sections.flatMap((section) =>
        section.rows.map((row) => ({ row, sectionId: section.id })),
      ),
    [group.sections],
  );
  const reveal = useRevealedRows(rows, group.id, `credits-fold-rows-${group.id}`);

  return (
    <>
      {shownSections(group.sections, reveal.shown).map((section) => {
        const headingId = `credits-${group.id}-${section.id}`;
        return (
          <section
            key={section.id}
            aria-labelledby={headingId}
            className="border-t border-separator pt-2 first:border-t-0 first:pt-0"
          >
            <h3 id={headingId} className="text-[13px] font-semibold text-muted">
              {section.title}
            </h3>
            <CreditList items={section.rows.map((row) => ({ row }))} layout="plain" />
          </section>
        );
      })}
      <CreditShowMore reveal={reveal} />
    </>
  );
}

function FoldContent({ group }: { group: FoldGroup }) {
  const [onlySection] = group.sections;
  if (group.sections.length === 1 && !onlySection.title) {
    return (
      <PagedCreditList
        items={onlySection.rows.map((row) => ({ row }))}
        layout="plain"
        resetKey={group.id}
        memorySlot={`credits-fold-rows-${group.id}`}
      />
    );
  }
  return <DepartmentSections group={group} />;
}

export function CreditFold({ group, className }: { group: FoldGroup; className?: string }) {
  const [isOpen, setIsOpen] = useRememberedState(`credits-fold-${group.id}`, false);

  return (
    <section className={cn(FOLD_FRAME, className)}>
      <Fold
        label={
          <>
            {group.title}{' '}
            <span className="ms-1.5 font-medium text-muted tabular-nums">{group.count}</span>
          </>
        }
        level={2}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
      >
        <FoldContent group={group} />
      </Fold>
    </section>
  );
}
