import type { Context } from '@opentelemetry/api';
import type { ReadableSpan, Span, SpanProcessor } from '@opentelemetry/sdk-trace-node';

import { runOutsideRender } from './outside-render';

export class OutsideRenderProcessor implements SpanProcessor {
  constructor(private readonly processor: SpanProcessor) {}

  onStart(span: Span, parentContext: Context): void {
    runOutsideRender(() => this.processor.onStart(span, parentContext));
  }

  onEnd(span: ReadableSpan): void {
    runOutsideRender(() => this.processor.onEnd(span));
  }

  forceFlush(): Promise<void> {
    return this.processor.forceFlush();
  }

  shutdown(): Promise<void> {
    return this.processor.shutdown();
  }
}
