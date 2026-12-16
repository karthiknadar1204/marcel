import type { ReactNode } from 'react';
import { Card, CardHeader, CardContent } from '@/components/ui/card';

export function Section({ title, desc, children }: { title: string; desc?: ReactNode; children: ReactNode }) {
  return <Card className="workspace-panel min-w-0 ring-0 sm:[--card-spacing:--spacing(5)]">
    <CardHeader className="gap-1.5">
      <h2>{title}</h2>
      {desc && <p className="leading-5 text-muted-foreground">{desc}</p>}
    </CardHeader>
    <CardContent className="min-w-0">{children}</CardContent>
  </Card>;
}
