import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  askAboutPush,
  closePushAsk,
  usePushDevice,
  usePushState,
  type PushState,
} from '@/entities/push-device';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { PushAskCard } from './push-ask-card';

const turnOn = jest.fn();
const refusePush = jest.fn();

jest.mock('next/navigation', () => ({ usePathname: () => window.location.pathname }));
jest.mock('@/entities/push-device', () => {
  const ask = jest.requireActual('@/entities/push-device/model/push-ask');
  return {
    askAboutPush: ask.askAboutPush,
    closePushAsk: ask.closePushAsk,
    usePushAsk: ask.usePushAsk,
    refusePush: () => refusePush(),
    rememberAsked: jest.fn(),
    rememberAskedOnHome: jest.fn(),
    useCanAskOnHome: () => false,
    usePushDevice: jest.fn(),
    usePushState: jest.fn(),
  };
});
jest.mock('@/entities/push-device/model/push-silence', () => ({ canAskAboutPush: () => true }));

const uk = getDictionary('uk');
const QUESTION = uk.push.ask.replyQuestion;

function onDevice(state: PushState) {
  jest.mocked(usePushState).mockReturnValue(state);
  jest.mocked(usePushDevice).mockReturnValue({ state, turnOn, turnOff: jest.fn() });
}

function renderAsk() {
  render(
    <I18nProvider locale="uk" dictionary={uk}>
      <PushAskCard />
    </I18nProvider>,
  );
  act(() => void askAboutPush('reply', 'Відгук опубліковано'));
}

describe('PushAskCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    onDevice({ status: 'off', isLost: false });
  });

  afterEach(() => act(() => closePushAsk()));

  it('confirms the action, then asks, and closes once push is on', async () => {
    turnOn.mockResolvedValue('on');
    renderAsk();
    expect(screen.getByRole('region', { name: QUESTION })).toHaveTextContent('Відгук опубліковано');

    fireEvent.click(screen.getByRole('button', { name: uk.push.turnOn }));

    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
    expect(refusePush).not.toHaveBeenCalled();
  });

  it('stays with the reason when turning on failed', async () => {
    turnOn.mockResolvedValue('failed');
    renderAsk();

    fireEvent.click(screen.getByRole('button', { name: uk.push.turnOn }));

    expect(await screen.findByRole('alert')).toHaveTextContent(uk.push.failed);
    expect(refusePush).not.toHaveBeenCalled();
  });

  it('stays without an error when the system dialog was closed', async () => {
    turnOn.mockResolvedValue('dismissed');
    renderAsk();

    fireEvent.click(screen.getByRole('button', { name: uk.push.turnOn }));
    await act(async () => {});

    expect(screen.getByRole('region', { name: QUESTION })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('counts «Не зараз» as a refusal', () => {
    renderAsk();

    fireEvent.click(screen.getByRole('button', { name: uk.push.ask.later }));

    expect(refusePush).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('shows the steps on an iPhone without the icon', async () => {
    onDevice({ status: 'needs-install', gap: 'browser' });
    renderAsk();

    fireEvent.click(screen.getByRole('button', { name: uk.push.showSteps }));

    expect(await screen.findByRole('dialog', { name: uk.push.install.title })).toBeInTheDocument();
    expect(turnOn).not.toHaveBeenCalled();
  });

  it('waits until an open sheet is closed', async () => {
    const sheet = document.createElement('div');
    sheet.setAttribute('role', 'dialog');
    document.body.append(sheet);
    renderAsk();
    expect(screen.queryByRole('region', { name: QUESTION })).toBeNull();

    sheet.remove();

    expect(await screen.findByRole('region', { name: QUESTION })).toBeInTheDocument();
  });
});
