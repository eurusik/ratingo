import { fireEvent, render, screen } from '@testing-library/react';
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

function renderCard(state: PushState, hasNothingToSend = false) {
  jest.mocked(usePushDevice).mockReturnValue({ state, turnOn, turnOff });
  return render(
    <I18nProvider locale="uk" dictionary={uk}>
      <PushDeviceCard hasNothingToSend={hasNothingToSend} />
    </I18nProvider>,
  );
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

  it('has nothing to press twice while turning on', () => {
    renderCard({ status: 'turning-on' });

    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(uk.push.turningOn);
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
