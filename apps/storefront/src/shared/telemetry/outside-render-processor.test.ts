import { AsyncLocalStorage } from 'node:async_hooks';

import { ROOT_CONTEXT } from '@opentelemetry/api';
import type { ReadableSpan, Span, SpanProcessor } from '@opentelemetry/sdk-trace-node';

import { OutsideRenderProcessor } from './outside-render-processor';

const render = new AsyncLocalStorage<string>();
const span = {} as Span & ReadableSpan;

function setup() {
  const rendersSeen: (string | undefined)[] = [];
  const seeRender = () => void rendersSeen.push(render.getStore());
  const inner = {
    onStart: jest.fn(seeRender),
    onEnd: jest.fn(seeRender),
    forceFlush: jest.fn().mockResolvedValue(undefined),
    shutdown: jest.fn().mockResolvedValue(undefined),
  } satisfies SpanProcessor;
  return { inner, rendersSeen, processor: new OutsideRenderProcessor(inner) };
}

describe('OutsideRenderProcessor', () => {
  it('hides the render in progress from the processor it wraps', () => {
    const { inner, rendersSeen, processor } = setup();

    render.run('prerender', () => {
      processor.onStart(span, ROOT_CONTEXT);
      processor.onEnd(span);
      expect(render.getStore()).toBe('prerender');
    });

    expect(rendersSeen).toEqual([undefined, undefined]);
    expect(inner.onStart).toHaveBeenCalledWith(span, ROOT_CONTEXT);
    expect(inner.onEnd).toHaveBeenCalledWith(span);
  });

  it('flushes and shuts down the processor it wraps', async () => {
    const { inner, processor } = setup();

    await processor.forceFlush();
    await processor.shutdown();

    expect(inner.forceFlush).toHaveBeenCalledTimes(1);
    expect(inner.shutdown).toHaveBeenCalledTimes(1);
  });
});
