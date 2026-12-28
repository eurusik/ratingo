import { Component, type ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { createPreloadedComponent } from './preloaded-component';

function Sheet({ title }: { title: string }) {
  return <p>{title}</p>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

class Boundary extends Component<{ children: ReactNode }, { message?: string }> {
  state: { message?: string } = {};
  static getDerivedStateFromError(error: Error) {
    return { message: error.message };
  }
  render() {
    return this.state.message ? <p>{this.state.message}</p> : this.props.children;
  }
}

function setup() {
  const load = jest.fn();
  const Preloaded = createPreloadedComponent<{ title: string }>(load);
  return { load, Preloaded };
}

describe('createPreloadedComponent', () => {
  it('renders straight away when the component was preloaded', async () => {
    const { load, Preloaded } = setup();
    load.mockResolvedValue(Sheet);
    await act(() => Preloaded.preload());

    render(<Preloaded title="Серії" />);

    expect(screen.getByText('Серії')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('loads on first render when nothing preloaded it', async () => {
    const { load, Preloaded } = setup();
    const pending = deferred<typeof Sheet>();
    load.mockReturnValue(pending.promise);

    const { container } = render(<Preloaded title="Серії" />);
    expect(container).toBeEmptyDOMElement();

    await act(async () => pending.resolve(Sheet));
    expect(screen.getByText('Серії')).toBeInTheDocument();
  });

  it('holds the place with the placeholder until the component arrives', async () => {
    const pending = deferred<typeof Sheet>();
    const Preloaded = createPreloadedComponent(() => pending.promise, <p>Завантаження</p>);

    render(<Preloaded title="Серії" />);
    expect(screen.getByText('Завантаження')).toBeInTheDocument();

    await act(async () => pending.resolve(Sheet));
    expect(screen.getByText('Серії')).toBeInTheDocument();
    expect(screen.queryByText('Завантаження')).not.toBeInTheDocument();
  });

  it('does not load before anything asks for it', () => {
    const { load } = setup();

    expect(load).not.toHaveBeenCalled();
  });

  it('loads only once for many callers', async () => {
    const { load, Preloaded } = setup();
    load.mockResolvedValue(Sheet);

    await act(() => Promise.all([Preloaded.preload(), Preloaded.preload()]));

    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed load', async () => {
    const { load, Preloaded } = setup();
    load.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(Sheet);

    await expect(Preloaded.preload()).rejects.toThrow('offline');
    await expect(Preloaded.preload()).resolves.toBe(Sheet);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('hands a failed load to the error boundary instead of staying blank', async () => {
    const { load, Preloaded } = setup();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    load.mockRejectedValue(new Error('chunk missing'));

    render(
      <Boundary>
        <Preloaded title="Серії" />
      </Boundary>,
    );

    expect(await screen.findByText('chunk missing')).toBeInTheDocument();
  });
});
