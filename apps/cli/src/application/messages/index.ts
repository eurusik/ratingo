import { type Language } from '../../domain/config';
import { type Misuse } from '../../domain/invocation';

import { en } from './en';
import { type Messages } from './messages';
import { uk } from './uk';

export { type Messages } from './messages';

const CATALOGS: Readonly<Record<Language, Messages>> = { uk, en };

export const messagesIn = (language: Language): Messages => CATALOGS[language];

export const explainMisuse = (messages: Messages, misuse: Misuse): string => {
  switch (misuse.kind) {
    case 'unknown-command':
      return messages.unknownCommand(misuse.word);
    case 'unknown-option':
      return messages.unknownOption(misuse.word);
    case 'extra-word':
      return messages.extraWord(misuse.word);
    case 'missing-file':
      return messages.restoreNeedsFile;
  }
};

export const isYes = (messages: Messages, answer: string): boolean =>
  messages.yesAnswers.includes(answer.trim().toLowerCase());
