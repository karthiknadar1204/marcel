export interface GeneratedBatch {
  earliestTs: number;
  visitors: { site_id: string; id: string; first_seen: number; name?: string | null; email?: string | null }[];
  sessions: {
    site_id: string;
    id: string;
    visitor_id: string;
    started_at: number;
    last_seen_at: number;
    duration: number;
    pageviews: number;
    goals: number;
    hostname: string;
    entry_page: string;
    exit_page: string;
    referrer: string | null;
    referrer_domain: string | null;
    source: string;
    channel: string;
    country: string | null;
    city: string | null;
    browser: string | null;
    os: string | null;
    device: string | null;
  }[];
  events: {
    site_id: string;
    session_id: string;
    visitor_id: string;
    ts: number;
    type: 'pageview' | 'goal';
    name: string | null;
    path: string;
  }[];
  payments: {
    id: string;
    site_id: string;
    provider: string;
    ts: number;
    amount: number;
    kind: 'payment';
    currency: string;
    visitor_id: string | null;
    session_id: string | null;
    customer_id: string | null;
    email: string | null;
    name: string | null;
  }[];
}
