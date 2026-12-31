'use client';

import { Button } from '@heroui/react';
import { Check, X, type LucideIcon } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation, type Dictionary } from '@/shared/i18n';
import { ResponsiveDialog } from '@/shared/ui';

export type RuleTopic = keyof Dictionary['fixText']['rules']['topics'];

interface RuleGroupProps {
  title: string;
  icon: LucideIcon;
  tone: string;
  rules: readonly string[];
}

function RuleGroup({ title, icon: Icon, tone, rules }: RuleGroupProps) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-bold text-muted">{title}</h3>
      <ul role="list" className="flex flex-col gap-3">
        {rules.map((rule) => (
          <li key={rule} className="flex items-start gap-3 text-base leading-snug text-foreground">
            <Icon aria-hidden className={cn('mt-px size-5 shrink-0', tone)} strokeWidth={2.6} />
            {rule}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FixRules({ topic }: { topic: RuleTopic }) {
  const { link, good, bad, topics } = useTranslation().dict.fixText.rules;
  const rules = topics[topic];

  return (
    <ResponsiveDialog
      title={rules.heading}
      backSteps={1}
      trigger={
        <Button
          variant="ghost"
          aria-label={`${link}. ${rules.heading}`}
          className="-my-3 -me-2 min-h-tap shrink-0 px-2 text-[15px] font-semibold text-accent data-[focus-visible=true]:ring-inset data-[focus-visible=true]:ring-offset-0 md:me-0 md:mt-0 md:-mb-1.5 md:h-8 md:min-h-8"
        >
          {link}
        </Button>
      }
    >
      <div className="flex flex-col gap-6 pt-1 pb-2">
        <RuleGroup title={good} icon={Check} tone="text-success" rules={rules.good} />
        <RuleGroup title={bad} icon={X} tone="text-danger" rules={rules.bad} />
      </div>
    </ResponsiveDialog>
  );
}
