import type { Analytics } from '../api/analytics.js';
import { clean } from './index.js';

const text = (label: string | null) => label ? clean(label).replaceAll('\n', ' ') : '(unknown)';
const percent = (value: number) => Number((value * 100).toFixed(2)) + '%';
function duration(ms: number) {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return seconds + 's';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + 'm ' + seconds % 60 + 's';
  return Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm';
}

function count(value: number, noun: string) {
  return value + ' ' + noun + (value === 1 ? '' : 's');
}

function metrics<T extends Record<keyof T, number>>(current: T, previous: T | null, priorPeriod: boolean) {
  const values = priorPeriod ? previous : current;
  return (label: string, key: keyof T, format: (n: number) => string) => {
    if (!values) return '';
    const rate = key === 'bounceRate' || key === 'conversionRate';
    const change = !priorPeriod && previous ? delta(current[key], previous[key], rate) : '';
    return label.padEnd(17) + format(values[key]) + change;
  };
}

function delta(current: number, before: number, rate: boolean) {
  if (!rate && !before) return '';
  const difference = current - before;
  const change = rate ? Number((difference * 100).toFixed(2)) + ' pp' : percent(difference / Math.abs(before));
  return '  (' + (difference > 0 ? '+' : '') + change + ')';
}

export function formatReport(data: Analytics) {
  const heading = data.domain + '  ·  ' + data.environment + '  ·  ' + data.report;
  if (data.report === 'realtime') return [heading, 'Online in the last 5 minutes  ' + data.online,
    ...data.pages.map(row => text(row.page) + '  ' + row.visitors)].join('\n');
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: data.timezone, dateStyle: 'medium', timeStyle: 'short' });
  const span = (range: typeof data.range) => date.formatRange(range.from, range.to);
  const header = [heading, span(data.range) + '  ' + data.timezone];
  const money = (amount: number) => data.currency + ' ' + (amount / 10 ** data.decimals).toFixed(data.decimals);
  function lines(previous: boolean): string[] {
    switch (data.report) {
      case 'realtime': return [];
      case 'revenue': {
        const metric = metrics(data.current, data.previous, previous);
        return [metric('Net revenue', 'revenue', money), metric('Payments', 'payments', String),
          metric('Customers', 'customers', String), metric('Conversion', 'conversionRate', percent),
          metric('Per visitor', 'revenuePerVisitor', money)];
      }
      case 'overview': {
        const metric = metrics(data.current, data.previous, previous);
        return [metric('Visitors', 'visitors', String), metric('Pageviews', 'pageviews', String), metric('Sessions', 'sessions', String),
          metric('Bounce rate', 'bounceRate', percent), metric('Avg. duration', 'avgDuration', duration),
          ...(!previous ? ['Online now       ' + data.online] : [])];
      }
      case 'bots': return (previous ? data.previous : data.current)?.map(row =>
        text(row.bot) + '  ' + text(row.category) + '  ' + count(row.requests, 'request')) ?? [];
      case 'funnels': return (previous ? data.previous : data.current)?.flatMap(f => [text(f.name), ...f.steps.map((step, i) =>
        '  ' + (i + 1) + '. ' + step.type + ' ' + text(step.value) + '  ' + step.visitors +
        (step.conversion === null ? '' : '  ' + percent(step.conversion) + ' converted') +
        (step.dropOff === null ? '' : '  ' + percent(step.dropOff) + ' drop-off'))]) ?? [];
      default: return (previous ? data.previous : data.current)?.map(row =>
        [text(row.label), count(row.visitors, 'visitor'), data.report === 'goals' ? count(row.completions ?? 0, 'completion') : count(row.pageviews ?? 0, 'view'),
          row.revenue ? money(row.revenue) : ''].filter(Boolean).join('  ')) ?? [];
    }
  }
  const section = (previous: boolean) => lines(previous).join('\n') || 'No matching data.';
  return [...header, section(false), ...(data.previousRange ?
    ['', 'Previous period  ' + span(data.previousRange), section(true)] : [])].join('\n');
}
