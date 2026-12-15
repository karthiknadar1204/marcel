import { IconFile, IconTarget } from '@tabler/icons-react';
import type { FunnelStat } from '../lib/api';

const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });

function rate(fraction: number) {
  if (fraction > 0 && fraction < 0.001) return '<0.1%';
  if (fraction > 0.999 && fraction < 1) return '>99.9%';
  return percent.format(fraction);
}

const columns = '@2xl:grid @2xl:grid-cols-[minmax(11rem,2fr)_minmax(0,3fr)_6rem_6rem_6rem] @2xl:items-center @2xl:gap-5';

export function FunnelResults({ steps }: { steps: FunnelStat[] }) {
  const started = steps[0]?.visitors;
  if (!started) {
    return <p className="py-8 text-center text-sm text-stone-500">No visitors reached the first step in this period.</p>;
  }

  const completed = steps[steps.length - 1].visitors;
  return (
    <div className="@container">
      <p className="mt-1 text-sm text-stone-500">
        <strong className="font-medium text-ink">{rate(completed / started)} completion</strong>
        <span className="mx-1" aria-hidden> · </span>
        {started.toLocaleString('en')} {started === 1 ? 'visitor' : 'visitors'} started
      </p>
      <div className={`mt-5 hidden pb-2 text-right text-xs text-stone-500 ${columns}`} aria-hidden>
        <span className="col-span-2 text-left">Step</span>
        <span>Visitors</span>
        <span title="Share of visitors who started the funnel">Reached</span>
        <span title="Share lost since the previous step">Drop-off</span>
      </div>
      <ol aria-label="Funnel steps" className="mt-4 @2xl:mt-0">
        {steps.map((step, index) => {
          const previous = steps[index - 1]?.visitors;
          const reached = step.visitors / started;
          const dropOff = previous ? (previous - step.visitors) / previous : null;
          const Icon = step.type === 'goal' ? IconTarget : IconFile;
          return (
            <li key={index} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-t border-stone-100 py-3 text-sm last:pb-1 ${columns}`}>
              <div className="flex min-w-0 items-center gap-2">
                <span className="w-5 shrink-0 text-xs text-stone-500">{String(index + 1).padStart(2, '0')}</span>
                <Icon aria-hidden size={16} className="shrink-0 text-stone-500" />
                <span className="sr-only">{step.type} </span>
                <span className="font-medium">{step.value}</span>
              </div>
              <div aria-hidden className="col-span-2 row-start-2 h-1.5 overflow-hidden rounded-full bg-stone-100 @2xl:col-auto @2xl:row-auto">
                <div className="h-full rounded-full bg-visitors" style={{ width: `${reached * 100}%` }} />
              </div>
              <span className="text-right">
                {step.visitors.toLocaleString('en')}
                <span className="text-stone-500 @2xl:sr-only"> {step.visitors === 1 ? 'visitor' : 'visitors'}</span>
              </span>
              <span className="text-xs text-stone-500 @2xl:text-right @2xl:text-sm @2xl:text-ink">
                {rate(reached)}<span className="@2xl:sr-only"> reached</span>
              </span>
              <span className="text-right text-xs text-stone-500 @2xl:text-sm">
                {dropOff === null ? <span className="hidden @2xl:inline">—</span> : (
                  <>{rate(dropOff)}<span className="@2xl:sr-only"> drop-off</span></>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
