import { useState } from 'react';
import { IconKey } from '@tabler/icons-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { api } from '../lib/api';
import { CopyField } from './Copy';

export function AnalyticsKey({ siteId }: { siteId: string }) {
  const [key, setKey] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function requestKey(action: 'reveal' | 'rotate') {
    setBusy(true);
    setError('');
    try {
      const rotating = action === 'rotate';
      const path = `/api/sites/${siteId}/${rotating ? 'rotate-key' : 'key'}`;
      const result = await api<{ api_key: string }>(path, { method: rotating ? 'POST' : 'GET' });
      setKey(result.api_key);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not ${action} the API key.`);
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">Store this key in <code className="wrap-anywhere">MARCEL_ANALYTICS_API_KEY</code> on your server.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={busy} onClick={() => key ? setKey('') : requestKey('reveal')}>
        <IconKey />{key ? 'Hide API key' : 'Reveal API key'}
      </Button>
      <AlertDialog open={open} onOpenChange={next => {
        if (busy) return;
        setOpen(next);
        setError('');
      }}>
        <AlertDialogTrigger render={<Button variant="outline" disabled={busy} />}>Rotate key</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Rotate the Marcel Analytics API key?</AlertDialogTitle>
            <AlertDialogDescription>The current key will stop working immediately for payments, goals and bot analytics. Update your server with the new key.</AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p role="alert">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => requestKey('rotate')}>Rotate key</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    {key && <CopyField value={key} />}
    {error && !open && <p role="alert">{error}</p>}
  </div>;
}
