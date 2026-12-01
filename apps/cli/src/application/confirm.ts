import { isYes } from './messages';
import { type Cli } from './ports';

type ConfirmDeps = Pick<Cli, 'options' | 'terminal' | 'messages' | 'interruptions'>;

export const confirm = async (
  { options, terminal, messages, interruptions }: ConfirmDeps,
  question: string,
): Promise<boolean> => {
  if (options.assumeYes) return true;
  const answer = options.noInput ? null : await terminal.ask(question);
  interruptions.checkpoint();
  if (answer === null) {
    terminal.problem(messages.needsYes);
    return false;
  }
  if (isYes(messages, answer)) return true;
  terminal.problem(messages.cancelled);
  return false;
};
