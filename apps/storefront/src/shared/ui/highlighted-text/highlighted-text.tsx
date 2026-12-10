import type { TextRange } from '@/shared/lib';

export function HighlightedText({ text, range }: { text: string; range?: TextRange }) {
  if (!range) return text;
  return (
    <>
      {text.slice(0, range.start)}
      <mark className="rounded-sm bg-accent/30 px-px text-inherit">
        {text.slice(range.start, range.end)}
      </mark>
      {text.slice(range.end)}
    </>
  );
}
