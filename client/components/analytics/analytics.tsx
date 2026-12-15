'use client';

import dynamic from 'next/dynamic';
import { DashboardSkeleton } from './components/Skeleton';

const loading = () => <div className="analytics"><DashboardSkeleton /></div>;
export const ProjectAnalytics = dynamic(() => import('./pages/Project'), { ssr:false, loading });
const Shared = dynamic(() => import('./pages/Dashboard').then(m => m.SharedDashboard), { ssr:false, loading });

export function PublicAnalytics({token}: {token:string}) {
  return <main className="analytics min-h-screen bg-black px-4 py-6 sm:px-8"><Shared token={token} /></main>;
}
