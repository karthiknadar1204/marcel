const { context, propagation, trace, SpanKind, SpanStatusCode } = require('@opentelemetry/api');
const { NodeTracerProvider, AlwaysOnSampler } = require('@opentelemetry/sdk-trace-node');
const { registerInstrumentations } = require('@opentelemetry/instrumentation');
const { HttpInstrumentation } = require('@opentelemetry/instrumentation-http');
const { UndiciInstrumentation } = require('@opentelemetry/instrumentation-undici');
const { PgInstrumentation } = require('@opentelemetry/instrumentation-pg');

const captures = new Map();
const ms = ([s, ns]) => s * 1000 + ns / 1e6;

function describe(span) {
  const a = span.attributes;
  const db = a['db.system.name'] || a['db.system'];
  if (db) return ['database', String(db) + ' ' + (a['db.operation.name'] || a['db.operation'] || 'query')];
  const method = a['http.request.method'] || a['http.method'];
  if (method && span.kind === SpanKind.CLIENT) {
    const host = a['server.address'] || a['net.peer.name'] || a['http.host'];
    if (host && !String(host).startsWith('127.0.0.1')) return ['http', method + ' ' + host];
    return ['runtime', 'Forward to Next.js'];
  }
  if (span.kind === SpanKind.SERVER) return ['server', 'Next.js request'];
  return ['app', span.name.split('?')[0]];
}

const processor = {
  onStart() {},
  onEnd(span) {
    const { spanId, traceId } = span.spanContext();
    const capture = captures.get(traceId);
    if (!capture || capture.root === spanId) return;
    if (capture.spans.length >= 100) {
      capture.truncated = true;
      return;
    }
    const [kind, name] = describe(span);
    capture.spans.push({
      id: spanId, parent: span.parentSpanContext?.spanId, kind, name: capture.clean(name).slice(0, 160).toWellFormed(),
      start: Math.max(0, ms(span.startTime) - capture.time), duration: ms(span.duration),
      error: span.status.code === SpanStatusCode.ERROR,
    });
  },
  async forceFlush() {},
  async shutdown() {},
};
new NodeTracerProvider({ sampler: new AlwaysOnSampler(), spanProcessors: [processor] }).register();
registerInstrumentations({ instrumentations: [
  new HttpInstrumentation(), new UndiciInstrumentation(), new PgInstrumentation({ enhancedDatabaseReporting: false }),
] });
const tracer = trace.getTracer('marcel');
exports.activeId = () => trace.getActiveSpan()?.spanContext().spanId;
exports.run = async (event, record, clean, serve) => {
  const parent = propagation.extract(context.active(), { traceparent: event.headers.traceparent });
  return tracer.startActiveSpan('Marcel request', { kind: SpanKind.SERVER }, parent, async span => {
    const { traceId, spanId } = span.spanContext();
    record.traceId = traceId;
    record.root = spanId;
    record.parent = span.parentSpanContext?.spanId;
    const capture = { root: spanId, time: ms(span.startTime), spans: record.spans, clean };
    captures.set(traceId, capture);
    try {
      await serve();
    } finally {
      if (capture.truncated) record.truncated = true;
      captures.delete(traceId);
      span.end();
    }
  });
};
