import { Activity, useEffect, useState, type ComponentProps } from 'react';
import { act, render, screen } from '@testing-library/react';
import { useCloseOnHide } from './close-on-hide';
import { useFreshAfterHide } from './fresh-after-hide';

const mounted = jest.fn();
let changeOpen: (isOpen: boolean) => void;

function Overlay() {
  useEffect(() => void mounted(), []);
  return <span>overlay</span>;
}

function Page({ closesOnHide }: { closesOnHide: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const generation = useFreshAfterHide(isOpen);
  useCloseOnHide(closesOnHide ? setIsOpen : ignore);
  useEffect(() => {
    changeOpen = setIsOpen;
  }, []);
  return (
    <>
      <output>{generation}</output>
      <Overlay key={generation} />
    </>
  );
}

const ignore = () => {};
const pageIn = (mode: ComponentProps<typeof Activity>['mode'], closesOnHide: boolean) => (
  <Activity mode={mode}>
    <Page closesOnHide={closesOnHide} />
  </Activity>
);

function visitAgain({ wasOpen, closesOnHide }: { wasOpen: boolean; closesOnHide: boolean }) {
  const { rerender } = render(pageIn('visible', closesOnHide));
  act(() => changeOpen(wasOpen));
  rerender(pageIn('hidden', closesOnHide));
  rerender(pageIn('visible', closesOnHide));
  return screen.getByRole('status').textContent;
}

describe('useFreshAfterHide', () => {
  it('starts the overlay afresh when the page left while it was open', () => {
    expect(visitAgain({ wasOpen: true, closesOnHide: true })).toBe('1');
  });

  it('keeps an overlay that was closed before the page left', () => {
    expect(visitAgain({ wasOpen: false, closesOnHide: true })).toBe('0');
  });

  it('keeps an overlay that stays open on return', () => {
    expect(visitAgain({ wasOpen: true, closesOnHide: false })).toBe('0');
  });
});
