import { act, fireEvent, render, screen } from '@testing-library/react';
import { refusePush, usePushDevice, type PushState } from '@/entities/push-device';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { PushDeviceCard } from './push-device-card';

const turnOn = jest.fn();
const turnOff = jest.fn();

jest.mock('@/entities/push-device', () => ({
  refusePush: jest.fn(),
  usePushDevice: jest.fn(),
  usePushState: jest.fn(),
}));

const uk = getDictionary('uk');
const copy = uk.settings.notifications.device;

const card = (hasNothingToSend = false) => (
  <I18nProvider locale="uk" dictionary={uk}>
    <PushDeviceCard hasNothingToSend={hasNothingToSend} />
  </I18nProvider>
);

function renderCard(state: PushState, hasNothingToSend = false) {
  jest.mocked(usePushDevice).mockReturnValue({ state, turnOn, turnOff });
  return render(card(hasNothingToSend));
}

describe('PushDeviceCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    turnOn.mockResolvedValue('on');
    turnOff.mockResolvedValue(undefined);
  });

  it('shows nothing where push cannot work', () => {
    expect(renderCard({ status: 'unavailable' }).container).toBeEmptyDOMElement();
  });

  it('turns the device on and off with one switch', () => {
    const { unmount } = renderCard({ status: 'off', isLost: false });
    fireEvent.click(screen.getByRole('switch', { name: new RegExp(copy.label) }));
    expect(turnOn).toHaveBeenCalledTimes(1);
    unmount();

    renderCard({ status: 'on' });
    fireEvent.click(screen.getByRole('switch', { name: new RegExp(copy.label) }));
    expect(turnOff).toHaveBeenCalledTimes(1);
    expect(refusePush).toHaveBeenCalledTimes(1);
  });

  it('keeps the focused switch while turning on, but takes no second press', () => {
    const { rerender } = renderCard({ status: 'off', isLost: false });
    const deviceSwitch = screen.getByRole('switch', { name: new RegExp(copy.label) });
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    act(() => deviceSwitch.focus());

    jest.mocked(usePushDevice).mockReturnValue({
      state: { status: 'turning-on' },
      turnOn,
      turnOff,
    });
    rerender(card());

    expect(deviceSwitch).toHaveFocus();
    expect(status).toHaveTextContent(uk.push.turningOn);
    fireEvent.click(deviceSwitch);
    expect(turnOn).not.toHaveBeenCalled();
  });

  it('says that the device was lost', () => {
    renderCard({ status: 'off', isLost: true });

    expect(screen.getByText(copy.lost)).toBeInTheDocument();
  });

  it('says that there is nothing to notify about yet', () => {
    renderCard({ status: 'on' }, true);

    expect(screen.getByText(copy.nothing)).toBeInTheDocument();
  });

  it('explains where to allow blocked notifications instead of a dead switch', () => {
    renderCard({ status: 'blocked' });

    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText(copy.path.browser)).toBeInTheDocument();
  });

  it.each([
    ['browser', uk.push.showSteps],
    ['in-app', copy.copyLink],
  ] as const)('gives an iPhone %s the next step', (gap, action) => {
    renderCard({ status: 'needs-install', gap });

    expect(screen.getByRole('button', { name: action })).toBeInTheDocument();
  });

  it('gives an old iPhone no button', () => {
    renderCard({ status: 'needs-install', gap: 'old-ios' });

    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Потрібна iOS 16.4 або новіша.')).toBeInTheDocument();
  });
});
