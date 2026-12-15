import { useEffect, useState } from 'react';
import { api } from './api';

type Result<T> = { request:string; data:T|null; error:string|null };

export function useApi<T>(url: string | null, reloadKey = 0) {
  const [result,setResult] = useState<Result<T> | null>(null);
  const request = `${url}:${reloadKey}`;

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    api<T>(url, {signal:controller.signal})
      .then(data => setResult({request,data,error:null}))
      .catch(error => {
        if (!controller.signal.aborted) setResult({request,data:null,error:error.message});
      });
    return () => controller.abort();
  }, [url,request]);

  const loading = !!url && result?.request !== request;
  return {data: url && result ? result.data : null, error: loading ? null : result?.error, loading};
}
