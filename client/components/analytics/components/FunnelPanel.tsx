import { useState } from 'react';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api, qs, type Funnel, type FunnelStat } from '../lib/api';
import { useDash } from '../lib/context';
import { useApi } from '../lib/useApi';
import { FunnelForm } from './FunnelForm';
import { FunnelResults } from './FunnelResults';
import { RowsSkeleton } from './Skeleton';

export function FunnelPanel() {
  const { base, shared } = useDash();
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { data: funnels, error, loading } = useApi<Funnel[]>(`${base}/funnels`, version);

  function refresh(id: string | null) {
    setCreating(false);
    setSelected(id);
    setVersion((v) => v + 1);
  }

  if (error) return <p role="alert" className="text-sm text-red-400">{error}</p>;
  if (loading || !funnels) return <RowsSkeleton rows={3} />;

  const current = funnels.find((f) => f.id === selected) ?? funnels[0];
  if (!current && shared) return <p className="p-8 text-center text-sm text-stone-500">No funnels yet.</p>;
  if (!current || creating) {
    return <FunnelForm onSave={refresh} onCancel={current ? () => setCreating(false) : null} />;
  }

  return (
    <div className="@container">
      <div className="flex items-center gap-2">
        {funnels.length === 1 ? (
          <h3 className="min-w-0 font-medium">{current.name}</h3>
        ) : (
          <Select value={current.id} onValueChange={setSelected}>
            <SelectTrigger aria-label="Funnel" className="min-w-0 max-w-full @lg:max-w-[60%]">
              <SelectValue className="min-w-0"><span className="truncate">{current.name}</span></SelectValue>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false} className="w-max max-w-[min(24rem,90vw)]">
              {funnels.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  <span className="whitespace-normal [overflow-wrap:anywhere]">{f.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {!shared && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Button
              size="sm" variant="outline" className="@max-sm:size-8 @max-sm:px-0"
              aria-label="New funnel" title="New funnel" onClick={() => setCreating(true)}
            >
              <IconPlus /> <span className="@max-sm:hidden">New funnel</span>
            </Button>
            <DeleteFunnel funnel={current} onDeleted={() => refresh(null)} />
          </div>
        )}
      </div>
      <FunnelReport id={current.id} />
    </div>
  );
}

function FunnelReport({ id }: { id: string }) {
  const { base, q, reloadKey } = useDash();
  const { data, error, loading } = useApi<FunnelStat[]>(`${base}/funnels/${id}/stats?${qs(q)}`, reloadKey);
  if (error) return <p role="alert" className="py-4 text-sm text-red-400">{error}</p>;
  if (loading || !data) return <RowsSkeleton rows={3} />;
  return <FunnelResults steps={data} />;
}

function DeleteFunnel({ funnel, onDeleted }: { funnel: Funnel; onDeleted: () => void }) {
  const { base } = useDash();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    setPending(true);
    try {
      await api(`${base}/funnels/${funnel.id}`, { method: 'DELETE' });
      onDeleted();
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
    }
  }

  return (
    <AlertDialog onOpenChange={() => setError('')}>
      <AlertDialogTrigger
        render={<Button variant="ghost" size="icon" className="text-stone-500 hover:text-red-400" />}
        aria-label="Delete funnel"
        title="Delete funnel"
      >
        <IconTrash />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete funnel?</AlertDialogTitle>
          <AlertDialogDescription className="[overflow-wrap:anywhere]">
            This removes “{funnel.name}”. Your recorded pages and goals will stay in analytics.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={pending} onClick={remove}>
            {pending ? 'Deleting…' : 'Delete funnel'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
