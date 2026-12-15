import { useState, type FormEvent } from 'react';
import { IconPlus, IconX } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api, type Funnel, type FunnelStep } from '../lib/api';
import { useDash } from '../lib/context';

type Props = { onSave: (id: string) => void; onCancel: (() => void) | null };

export function FunnelForm({ onSave, onCancel }: Props) {
  const { base } = useDash();
  const [name, setName] = useState('');
  const [steps, setSteps] = useState<FunnelStep[]>([
    { type: 'page', value: '/' },
    { type: 'goal', value: '' },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function update(index: number, patch: Partial<FunnelStep>) {
    setSteps((items) => items.map((step, i) => i === index ? { ...step, ...patch } : step));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const funnel = await api<Funnel>(`${base}/funnels`, { method: 'POST', json: { name, steps } });
      onSave(funnel.id);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <form className="max-w-xl space-y-3" onSubmit={save}>
      <label className="block text-sm font-medium">
        Funnel name
        <Input required maxLength={100} className="mt-1.5" value={name} onChange={(e) => setName(e.target.value)} placeholder="Signup funnel" />
      </label>
      <p className="text-sm text-stone-500">
        Visitors must complete the steps in order. Use <code>/blog/*</code> to match any page under <code>/blog/</code>.
      </p>
      {steps.map((step, i) => (
        <div key={i} className="flex items-center gap-2">
          <Select value={step.type} onValueChange={(type) => {
            if (type === 'page' || type === 'goal') update(i, { type });
          }}>
            <SelectTrigger aria-label={`Step ${i + 1} type`} className="w-24 shrink-0">
              <SelectValue>{step.type === 'page' ? 'Page' : 'Goal'}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              <SelectItem value="page">Page</SelectItem>
              <SelectItem value="goal">Goal</SelectItem>
            </SelectContent>
          </Select>
          <Input
            required
            maxLength={200}
            aria-label={`Step ${i + 1} ${step.type === 'page' ? 'path' : 'goal name'}`}
            value={step.value}
            onChange={(e) => update(i, { value: e.target.value })}
            placeholder={step.type === 'page' ? '/pricing' : 'signup'}
          />
          <Button
            type="button" size="icon" variant="ghost" disabled={steps.length <= 2} aria-label={`Remove step ${i + 1}`}
            onClick={() => setSteps((items) => items.filter((_, j) => j !== i))}
          >
            <IconX />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={steps.length >= 10} onClick={() => setSteps([...steps, { type: 'page', value: '' }])}>
          <IconPlus /> Step
        </Button>
        <Button type="submit" size="sm" disabled={saving || !name.trim() || steps.some((s) => !s.value.trim())}>
          {saving ? 'Saving…' : 'Save funnel'}
        </Button>
        {onCancel && <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onCancel}>Cancel</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    </form>
  );
}
