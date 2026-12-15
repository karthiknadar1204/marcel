type Fields<T extends string> = Record<T,string|null>;
export type Details = Fields<'country'|'city'|'device'|'browser'|'os'>;
export type Person = Details & Fields<'name'|'email'>;
type Acquisition = Fields<'source'|'referrer_domain'|'utm_campaign'|'ref'>;
export type Visit = Details & Acquisition & {
  id:string; referrer:string|null; started_at:number; last_seen_at:number; duration:number;
};
export type Payment = {
  id:string; ts:number; kind:string; renewal:number; amount:number;
  original_currency:string|null; original_amount:number|null;
};
export type Customer = Payment & Person & Acquisition & Fields<'visitor_id'|'pay_name'|'pay_email'|'session_id'|'matched_by'> & {
  visits:number; first_seen:number|null;
};
export type Visitor = Person & Acquisition & {
  visitor_id:string; first_seen:number; last_seen:number; duration:number; sessions:number; spent:number; pageviews:number;
};
