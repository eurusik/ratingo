'use client';

import type { PersonPage } from '@/shared/api';

interface PersonViewProps {
  initialPerson: PersonPage;
  today: string;
}

export function PersonView({ initialPerson }: PersonViewProps) {
  return (
    <article className="flex flex-col gap-7 pb-10 md:gap-10">
      <h1 className="text-[30px] leading-[1.05] font-extrabold tracking-[-0.03em] md:text-[52px]">
        {initialPerson.name}
      </h1>
    </article>
  );
}
