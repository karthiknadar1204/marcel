import { randomBytes } from 'node:crypto';
import { format } from 'node:util';

const emit = console.info.bind(console);
const secrets = Object.values(JSON.parse(process.env.MARCEL_ENV || '{}'))
  .filter(value => typeof value === 'string' && value.length > 0)
  .sort((a, b) => b.length - a.length);

function clean(text) {
  for (const secret of secrets) text = text.replaceAll(secret, '[redacted]');
  return text.replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/(bearer|basic)\s+\S+/gi, '$1 [redacted]')
    .replace(/((?:password|token|api[_-]?key|secret|authorization|cookie)["']?\s*[:=]\s*).*/gi, '$1[redacted]')
    .replace(/(\w+:\/\/)[^\/\s]+@/g, '$1[redacted]@')
    .replace(/\?[^\s]+/g, '?[redacted]').replaceAll('\0', '');
}

let current;
for (const level of ['debug', 'info', 'log', 'warn', 'error']) {
  const original = console[level].bind(console);
  console[level] = (...args) => {
    const message = clean(format(...args)).slice(0, 2048);
    if (!current) return original(message);
    const { record, started, tracer } = current;
    if (record.logs.length >= 32) {
      record.truncated = true;
      return;
    }
    record.logs.push({ level, message, offset: performance.now() - started, span: tracer?.activeId() });
  };
}

export function observe(handle, tracer) {
  return awslambda.streamifyResponse(async (event, stream, context) => {
    context.callbackWaitsForEmptyEventLoop = false;
    const started = performance.now();
    const record = {
      requestId: context.awsRequestId, method: event.requestContext.http.method,
      path: clean(event.rawPath.split('?')[0]).slice(0, 1024),
      host: clean(event.headers.host || '').slice(0, 255),
      traceId: randomBytes(16).toString('hex'), root: randomBytes(8).toString('hex'),
      startedAt: Date.now(), logs: [], spans: [], truncated: false,
    };
    current = { record, started, tracer };
    const serve = () => {
      emit('MARCEL_START ' + JSON.stringify(record));
      return handle(event, (statusCode, headers, cookies) => {
        record.status = statusCode;
        return awslambda.HttpResponseStream.from(stream, {
          statusCode, cookies, headers: { ...headers, 'x-marcel-request-id': record.requestId, 'x-marcel-trace-id': record.traceId },
        });
      }, record);
    };
    try {
      if (tracer) await tracer.run(event, record, clean, serve);
      else await serve();
    } catch (error) {
      record.status = 502;
      console.error(error);
      throw new Error('Request processing failed');
    } finally {
      current = undefined;
      record.duration = performance.now() - started;
      emit('MARCEL_REQUEST ' + JSON.stringify(record));
    }
  });
}
