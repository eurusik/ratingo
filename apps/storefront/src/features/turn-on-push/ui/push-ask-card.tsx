'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Button, Card, toast } from '@heroui/react';
import { Check } from 'lucide-react';
import {
  closePushAsk,
  refusePush,
  rememberAsked,
  rememberAskedOnHome,
  useCanAskOnHome,
  usePushAsk,
  usePushState,
  type PushAsk,
} from '@/entities/push-device';
import { HOME_ROUTE } from '@/shared/config';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  isAndroidDevice,
  isIosDevice,
  isIpad,
  isStandaloneApp,
  track,
  useHasOpenOverlay,
  useOnCalmMoment,
  useTrueAfterHydration,
} from '@/shared/lib';
import { useTurnOnPush } from '../model/turn-on-push';
import { InstallSteps } from './install-steps';

const HOME_ASK_CALM_MS = 3000;
const HOME_TOPIC = 'home';

const readIsInstalledOnPhone = () => isStandaloneApp() && (isIosDevice() || isAndroidDevice());

interface AskProps {
  topic: PushAsk['topic'] | typeof HOME_TOPIC;
  done: string;
  question: string;
  text?: string;
  onShown: () => void;
  onClose: () => void;
  onShowSteps: () => void;
}

const ASK_ACTION = 'h-12 flex-[1_1_8rem] rounded-full text-[15px] font-bold';

function Ask({ topic, done, question, text, onShown, onClose, onShowSteps }: AskProps) {
  const { dict } = useTranslation();
  const copy = dict.push;
  const needsInstall = usePushState().status === 'needs-install';
  const { turnOn, isTurningOn } = useTurnOnPush('ask');
  const [hasFailed, setHasFailed] = useState(false);
  const explanation = needsInstall
    ? interpolate(copy.ask.needsInstall, { device: isIpad() ? 'iPad' : 'iPhone' })
    : text;

  useEffect(() => {
    onShown();
    track('push_ask', { topic, answer: 'shown' });
  }, [onShown, topic]);

  const accept = async () => {
    if (needsInstall) {
      track('push_ask', { topic, answer: 'steps' });
      onClose();
      onShowSteps();
      return;
    }
    setHasFailed(false);
    const result = await turnOn();
    if (result === 'failed') setHasFailed(true);
    if (result === 'on') toast.success(copy.success[topic]);
    if (result === 'blocked') toast(copy.waitsInBell);
    if (result === 'on' || result === 'blocked') onClose();
  };

  const refuse = () => {
    track('push_ask', { topic, answer: 'later' });
    refusePush();
    onClose();
    toast(copy.waitsInBell);
  };

  return (
    <Card
      role="region"
      aria-label={question}
      className="pointer-events-auto w-full animate-rise-in gap-3.5 bg-overlay p-4.5 text-overlay-foreground shadow-overlay motion-reduce:animate-none"
    >
      <Card.Header className="gap-1.5">
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Check aria-hidden strokeWidth={2.8} className="size-4.5 shrink-0 text-success" />
          {done}
        </p>
        <Card.Title className="text-lg leading-snug font-extrabold text-balance">
          {question}
        </Card.Title>
        {explanation ? (
          <Card.Description className="text-pretty">{explanation}</Card.Description>
        ) : null}
        {hasFailed ? (
          <p role="alert" className="text-sm text-danger">
            {copy.failed}
          </p>
        ) : null}
      </Card.Header>
      <Card.Footer className="flex-wrap gap-2">
        <Button isPending={isTurningOn} onPress={() => void accept()} className={ASK_ACTION}>
          {needsInstall ? copy.showSteps : isTurningOn ? copy.turningOn : copy.turnOn}
        </Button>
        <Button
          variant="secondary"
          isDisabled={isTurningOn}
          onPress={refuse}
          className={ASK_ACTION}
        >
          {copy.ask.later}
        </Button>
      </Card.Footer>
    </Card>
  );
}

function useActionAsk(pathname: string | null): PushAsk | null {
  const ask = usePushAsk();
  const isElsewhere = ask !== null && ask.pathname !== pathname;

  useEffect(() => {
    if (isElsewhere) closePushAsk();
  }, [isElsewhere]);

  return isElsewhere ? null : ask;
}

function useHomeAsk(pathname: string | null) {
  const isInstalled = useTrueAfterHydration(readIsInstalledOnPhone);
  const canAsk = useCanAskOnHome();
  const [isOpen, setIsOpen] = useState(false);
  const isAtHome = isInstalled && pathname === HOME_ROUTE;
  if (isOpen && !isAtHome) setIsOpen(false);
  const isWaiting = isAtHome && canAsk && !isOpen;
  const hasOpenOverlay = useHasOpenOverlay(isWaiting);
  const open = useCallback(() => setIsOpen(true), []);
  useOnCalmMoment(isWaiting && !hasOpenOverlay, HOME_ASK_CALM_MS, open);

  return { isOpen, close: () => setIsOpen(false) };
}

export function PushAskCard() {
  const { dict } = useTranslation();
  const copy = dict.push.ask;
  const pathname = usePathname();
  const ask = useActionAsk(pathname);
  const home = useHomeAsk(pathname);
  const [areStepsOpen, setAreStepsOpen] = useState(false);
  const showSteps = () => setAreStepsOpen(true);
  const [shownAsk, setShownAsk] = useState<PushAsk | null>(null);
  const isUncovered = !useHasOpenOverlay(ask !== null && ask !== shownAsk);
  if (ask !== shownAsk && (ask === null || isUncovered)) setShownAsk(ask);

  const renderAsk = (): ReactNode => {
    if (shownAsk && shownAsk === ask) {
      return (
        <Ask
          key={shownAsk.topic}
          topic={shownAsk.topic}
          done={shownAsk.done}
          question={shownAsk.topic === 'reply' ? copy.replyQuestion : dict.push.thisDevice}
          onShown={rememberAsked}
          onClose={closePushAsk}
          onShowSteps={showSteps}
        />
      );
    }
    if (!home.isOpen) return null;
    return (
      <Ask
        key={HOME_TOPIC}
        topic={HOME_TOPIC}
        done={copy.home.done}
        question={copy.home.question}
        text={copy.home.text}
        onShown={rememberAskedOnHome}
        onClose={home.close}
        onShowSteps={showSteps}
      />
    );
  };

  return (
    <>
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--safe-bottom)+var(--spacing-tab-bar)+1.375rem)] z-30 mx-auto max-w-100 md:bottom-6"
      >
        {renderAsk()}
      </div>
      <InstallSteps isOpen={areStepsOpen} onOpenChange={setAreStepsOpen} />
    </>
  );
}
