import { useId } from 'react';
import { useTranslation } from '@/shared/i18n';
import { CommandBox } from './command-box';
import { HowToSteps } from './how-to';

export function CodeSource() {
  const { dict } = useTranslation();
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-2xl bg-default/60 p-4 text-sm leading-relaxed"
    >
      <h2 id={titleId} className="font-semibold">
        {dict.code.howTitle}
      </h2>
      <p className="text-pretty">{dict.code.fromInstall}</p>
      <p className="text-pretty">{dict.code.notSeen}</p>
      <CommandBox command={dict.code.cliCommand} />
      <details>
        <summary className="min-h-tap cursor-pointer content-center font-semibold">
          {dict.code.dockerTitle}
        </summary>
        <div className="pt-3">
          <HowToSteps
            steps={[
              dict.code.howOpen,
              <>
                {dict.code.howRun}
                <CommandBox command={dict.code.command} />
                <span className="text-muted">{dict.code.commandNote}</span>
                <span className="text-muted">{dict.code.howRunOtherwise}</span>
              </>,
              <>
                {dict.code.howFind}
                <CommandBox command={dict.code.logExample} canCopy={false} />
              </>,
            ]}
          />
        </div>
      </details>
    </section>
  );
}
