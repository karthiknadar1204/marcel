import type { Analytics } from '../api/analytics.js';
import { clean } from './index.js';

const text = (label: string | null) => label ? clean(label).replaceAll('\n', ' ') : '(unknown)';
const percent = (value: number) => Number((value * 100).toFixed(2)) + '%';
const duration = (ms: number) => Math.floor(ms / 60000) + 'm ' + Math.floor(ms / 1000) % 60 + 's';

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
      case 'overview':
      case 'revenue': {
        const k = previous ? data.previous : data.current;
        if (!k) return [];
        if (data.report === 'revenue') return ['Net revenue      ' + money(k.revenue), 'Payments         ' + k.payments,
          'Customers        ' + k.customers, 'Conversion       ' + percent(k.conversionRate),
          'Per visitor      ' + money(k.revenuePerVisitor)];
        return ['Visitors         ' + k.visitors, 'Pageviews        ' + k.pageviews, 'Sessions         ' + k.sessions,
          'Bounce rate      ' + percent(k.bounceRate), 'Avg. duration    ' + duration(k.avgDuration),
          ...(!previous ? ['Online now       ' + data.online] : [])];
      }
      case 'bots': return (previous ? data.previous : data.current)?.map(row =>
        text(row.bot) + '  ' + text(row.category) + '  ' + row.requests + ' requests') ?? [];
      case 'funnels': return (previous ? data.previous : data.current)?.flatMap(f => [text(f.name), ...f.steps.map((step, i) =>
        '  ' + (i + 1) + '. ' + step.type + ' ' + text(step.value) + '  ' + step.visitors +
        (step.conversion === null ? '' : '  ' + percent(step.conversion) + ' converted') +
        (step.dropOff === null ? '' : '  ' + percent(step.dropOff) + ' drop-off'))]) ?? [];
      default: return (previous ? data.previous : data.current)?.map(row =>
        [text(row.label), row.visitors + ' visitors', (row.pageviews ?? 0) + (data.report === 'goals' ? ' completions' : ' views'),
          row.revenue ? money(row.revenue) : ''].filter(Boolean).join('  ')) ?? [];
    }
  }
  const section = (previous: boolean) => lines(previous).join('\n') || 'No matching data.';
  return [...header, section(false), ...(data.previousRange ?
    ['', 'Previous period  ' + span(data.previousRange), section(true)] : [])].join('\n');
}
