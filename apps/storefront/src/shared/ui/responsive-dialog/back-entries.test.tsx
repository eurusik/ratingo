import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { whenBackEntriesAreReleased } from '@ratingo/ui/overlay';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { Sheet } from '../sheet';

const LEAVE = { title: 'Скинути зміни?', text: 'Текст зникне', keep: 'Лишити', confirm: 'Скинути' };

function Wizard({ asksFrom = Infinity }: { asksFrom?: number }) {
  const [step, setStep] = useState(0);
  const [isAsking, setIsAsking] = useState(false);
  const goBack = () => setStep((current) => current - 1);

  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      <button type="button" onClick={() => setStep(1)}>
        Відкрити
      </button>
      <Sheet
        isOpen={step > 0}
        backSteps={step}
        onOpenChange={() => setStep(0)}
        onSystemBack={() => (step >= asksFrom ? setIsAsking(true) : goBack())}
        title={`Крок ${step}`}
      >
        <button type="button" onClick={() => setStep((current) => current + 1)}>
          Далі
        </button>
        <button type="button" onClick={() => setStep(1)}>
          На початок
        </button>
        <button type="button" onClick={() => setStep(0)}>
          Готово
        </button>
      </Sheet>
      <ConfirmDialog
        copy={LEAVE}
        isOpen={isAsking}
        onKeep={() => setIsAsking(false)}
        onConfirm={() => {
          setIsAsking(false);
          goBack();
        }}
      />
    </I18nProvider>
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name, hidden: true }));

const heldEntries = () => Number(window.history.state?.overlayDepth ?? 0);

const travel = (distance: number) =>
  act(async () => {
    const arrived = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    );
    window.history.go(distance);
    await arrived;
  });

const swipeBack = () => travel(-1);

const expectStep = (step: number) =>
  waitFor(() => {
    expect(screen.getByRole('dialog', { name: `Крок ${step}` })).toBeInTheDocument();
    expect(heldEntries()).toBe(step);
  });

const expectQuestion = () =>
  waitFor(() => {
    expect(screen.getByRole('alertdialog', { name: LEAVE.title })).toBeInTheDocument();
    expect(heldEntries()).toBe(2);
  });

const expectClosed = () =>
  waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(heldEntries()).toBe(0);
  });

describe('a swipe back over an open sheet', () => {
  const openStep = async (step: number, asksFrom?: number) => {
    render(<Wizard asksFrom={asksFrom} />);
    press('Відкрити');
    for (let index = 1; index < step; index++) press('Далі');
    await expectStep(step);
  };

  it('goes one step back and closes the sheet from the first one', async () => {
    await openStep(3);

    await swipeBack();
    await expectStep(2);
    await swipeBack();
    await expectStep(1);
    await swipeBack();
    await expectClosed();
  });

  it('asks before it drops what was typed, and answers the question on the next swipe', async () => {
    await openStep(2, 2);

    await swipeBack();
    await expectQuestion();

    await swipeBack();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    await expectStep(2);

    await swipeBack();
    await expectQuestion();
    fireEvent.click(screen.getByRole('button', { name: LEAVE.confirm }));
    await expectStep(1);
    await swipeBack();
    await expectClosed();
  });

  it('returns to the entries it has instead of adding new ones that iOS would skip', async () => {
    await openStep(2, 2);
    const pushState = jest.spyOn(window.history, 'pushState');

    for (let swipes = 0; swipes < 3; swipes++) {
      await swipeBack();
      await expectQuestion();
      await swipeBack();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      await expectStep(2);
    }

    expect(pushState).not.toHaveBeenCalled();
    pushState.mockRestore();
  });

  it('leaves no extra entries when the sheet is closed or goes to its start by a button', async () => {
    await openStep(3);

    press('На початок');
    await expectStep(1);
    press('Далі');
    await expectStep(2);
    press('Готово');
    await expectClosed();
  });

  it('keeps its entries when the sheet opens again before the old ones are gone', async () => {
    await openStep(2);

    press('Готово');
    press('Відкрити');
    await expectStep(1);
    await swipeBack();
    await expectClosed();
  });

  it('returns from a leftover entry when nothing is open any more', async () => {
    await openStep(1);
    press('Готово');
    await expectClosed();

    await travel(1);

    await waitFor(() => expect(heldEntries()).toBe(0));
  });

  it('lets the next screen open only after the entries are gone', async () => {
    await openStep(2);

    press('Готово');
    await act(async () => {});
    expect(heldEntries()).toBe(2);
    await act(() => whenBackEntriesAreReleased());

    expect(heldEntries()).toBe(0);
  });
});
