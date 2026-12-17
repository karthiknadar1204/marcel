import { createHash, createHmac } from 'node:crypto';
import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { analyticsDb } from '../src/analytics/database';
import { issueAgentToken, type CliScope } from '../src/services/cli-auth';
import { projects } from '../src/models';

test('analytics requires a Marcel session',async () => {
  const path = `/api/projects/${crypto.randomUUID()}/analytics/sites`;
  expect((await app.request(path)).status).toBe(401);
});

test('analytics does not expose MCP or its OAuth server', async () => {
  for (const path of ['/mcp', '/oauth/register', '/oauth/authorize', '/oauth/token', '/oauth/revoke']) {
    expect((await app.request(path, {method:'POST'})).status).toBe(404);
  }
  for (const path of ['/mcp', '/oauth/authorize', '/.well-known/oauth-protected-resource/mcp',
    '/.well-known/oauth-authorization-server', '/.well-known/openid-configuration']) {
    expect((await app.request(path)).status).toBe(404);
  }
});

test.skipIf(!process.env.TEST_ANALYTICS)('project analytics lifecycle, attribution and privacy', async () => {
  const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  const create = async () => helpers.saveUser(helpers.createUser({ workspaceSlug: crypto.randomUUID(), email: `${crypto.randomUUID()}@example.test` }));
  const owner = await create();
  const guest = await create();
  try {
    const [project] = await db.insert(projects).values({
      userId: owner.id, name:'Analytics', githubAccountId:'1', repositoryId:1, repository:'example/site',
      private:true,branch:'main',root:'.',
    }).returning();
    const base = `/api/projects/${project.id}/analytics/sites`;
    const {headers} = await helpers.login({userId:owner.id});
    headers.set('content-type','application/json');
    const other = await helpers.login({userId:guest.id});
    expect((await app.request(base,{headers:other.headers})).status).toBe(404);
    async function request(path:string,method:string,body?:unknown,identity:HeadersInit=headers) {
      const res = await app.request(path,{headers:identity,method,body:JSON.stringify(body)});
      if (!res.ok) throw new Error(`${method} ${path.split('/share/')[0]} ${res.status} ${await res.text()}`);
      return res.json().catch(() => null);
    }
    const input = {name:'Analytics',domain:'example.test',timezone:'Asia/Kolkata',currency:'USD'};
    const cli = '/api/v1/cli/projects/'+project.id+'/analytics/';
    async function token(scopes: CliScope[]) {
      const result = await issueAgentToken(owner.id, 'reports', scopes, project.id, 1);
      return {authorization:'Bearer '+result.token, 'content-type':'application/json'};
    }
    const reader = await token(['analytics:read','revenue:read']);
    const traffic = await token(['analytics:read']);
    const writer = await token(['projects:read','analytics:read','analytics:write']);
    const read = (route: string) => request(cli+route, 'GET', undefined, reader);
    expect((await read('verify')).site).toBeNull();
    expect((await app.request(cli+'overview',{headers})).status).toBe(401);
    expect((await app.request(cli+'overview',{headers:await token(['projects:read'])})).status).toBe(403);
    expect((await app.request(cli.replace(project.id,crypto.randomUUID())+'overview',{headers:reader})).status).toBe(403);
    const config = {domain:input.domain,currency:input.currency,timezone:input.timezone,environment:'production'};
    const setup = {method:'POST',body:JSON.stringify(config)};
    expect((await app.request(cli+'setup',{...setup,headers:reader})).status).toBe(403);
    expect((await app.request(cli+'setup',{...setup,headers:writer})).status).toBe(403);
    const site = await request(base,'POST',{...input,environment:'production'});
    const preview = await request(cli+'setup','POST',{...config,environment:'preview'},writer);
    expect((await request(cli+'setup?env=preview','GET',undefined,writer)).site).toEqual(preview);
    expect((await app.request(cli+'setup',{method:'POST',headers:writer,body:JSON.stringify({...config,environment:'preview'})})).status).toBe(409);
    expect((await read('overview?env=preview')).current.visitors).toBe(0);
    for (const route of ['key','visitors','customers','overview?from=2025-01-01','overview?limit=0','pages?filters=%7B%22bad%22:1%7D']) {
      expect((await app.request(cli+route,{headers:reader})).status).toBeGreaterThanOrEqual(400);
    }
    expect(site.api_key).toBeUndefined();
    const path = base+'/'+site.id;
    const get = (url:string) => request(path+'/'+url,'GET');
    expect((await app.request(path+'/tokens', {headers})).status).toBe(404);
    expect((await app.request(path+'/tokens', {headers, method:'POST'})).status).toBe(404);
    expect((await app.request(path+'/key', {headers:other.headers})).status).toBe(404);
    const response = await app.request(path+'/key', {headers});
    expect(response.headers.get('cache-control')).toContain('no-store');
    const {api_key} = await response.json();
    expect(api_key).toMatch(/^ml_/);
    expect((await request(path,'GET')).api_key).toBeUndefined();
    const server = {authorization:'Bearer '+api_key};
    const event = {w:site.id,u:'https://example.test/?utm_source=linkedin&utm_medium=social&utm_campaign=launch-week',vid:'visitor_123',sid:'session_123',t:'pageview'};
    const pageview = (body:unknown) => request('/api/event','POST',body,{'user-agent':'Mozilla/5.0 Chrome/125.0'});
    await pageview(event);
    await pageview({...event,u:'https://example.test/signup'});
    await pageview({...event,t:'identify',p:{name:'Alice',email:'alice@example.test'}});
    await request('/api/v1/goals','POST',{visitor_id:event.vid,name:'signup'},server);
    const sale = {transaction_id:'order1',amount:25,visitor_id:event.vid,session_id:event.sid,email:'alice@example.test'};
    for (let i=0;i<2;i++) await request('/api/v1/payments','POST',sale,server);
    await request('/api/v1/payments','POST',{...sale,amount:5,refunded:true},server);
    expect((await get('overview?compare=1')).current).toMatchObject({visitors:1,pageviews:2,revenue:2000,payments:1});
    expect((await request(base+'/'+preview.id+'/overview','GET')).current.visitors).toBe(0);
    expect((await get('breakdown?dim=page')).length).toBe(2);
    expect((await get('breakdown?dim=campaign'))[0]).toMatchObject({label:'launch-week',visitors:1,revenue:2000});
    await Promise.all(['customers','visitors','visitors/'+event.vid,'bots','realtime','pending-payments','push/subscriptions',
      'breakdown?dim=source','breakdown?dim=goal','overview?filters='+encodeURIComponent(JSON.stringify({goal:'signup'}))].map(get));
    const funnel = await request(path+'/funnels','POST',{name:'Conversion',steps:[{type:'page',value:'/'},{type:'goal',value:'signup'}]});
    expect((await get('funnels/'+funnel.id+'/stats'))[1].visitors).toBe(1);
    await request(path+'/notes','POST',{text:'Release',date:new Date().toISOString().slice(0,10)});
    const secret = crypto.randomUUID();
    const standard = 'whsec_'+btoa(secret);
    const saved = await request(path,'PATCH',{stripe_webhook_secret:secret, dodo_webhook_secret:standard,
      polar_webhook_secret:standard, razorpay_webhook_secret:secret});
    const stored = await analyticsDb.prepare('SELECT * FROM analytics_sites WHERE id = ?').bind(site.id).first();
    expect(stored?.key_hash).toBe(createHash('sha256').update(api_key).digest('hex'));
    expect(stored?.api_key).toBeTruthy();
    expect(stored?.api_key === api_key).toBeFalse();
    for (const provider of ['stripe','dodo','polar','razorpay']) {
      const field = provider + '_webhook_secret';
      expect(saved[field]).toBe('••••••••');
      expect(stored?.[field]).toBeTruthy();
      expect(stored?.[field] === secret || stored?.[field] === standard).toBeFalse();
    }
    expect((await app.request('/api/webhooks/stripe/'+site.id,{method:'POST',body:'{}'})).ok).toBeFalse();
    const metadata = {ml_site_id:site.id,ml_visitor_id:event.vid,ml_session_id:event.sid};
    const signed = async (provider:string, payload:unknown) => {
      const body = JSON.stringify(payload);
      const ts = String(Math.floor(Date.now()/1000));
      const id = crypto.randomUUID();
      const hmac = createHmac('sha256',secret);
      const signature:Record<string,string> = {};
      if (provider === 'stripe') signature['stripe-signature'] = `t=${ts},v1=${hmac.update(ts+'.'+body).digest('hex')}`;
      else if (provider === 'razorpay') signature['x-razorpay-signature'] = hmac.update(body).digest('hex');
      else {
        signature['webhook-id'] = id;
        signature['webhook-timestamp'] = ts;
        signature['webhook-signature'] = 'v1,'+hmac.update([id,ts,body].join('.')).digest('base64');
      }
      await request(`/api/webhooks/${provider}/${site.id}`,'POST',payload,signature);
    };
    const timestamp = new Date().toISOString();
    await signed('dodo',{type:'payment.succeeded',data:{payment_id:'payment1',total_amount:500,currency:'USD',metadata}});
    await signed('stripe',{type:'checkout.session.completed',data:{object:{id:'payment2',payment_status:'paid',amount_total:500,currency:'usd',metadata}}});
    const order = {id:crypto.randomUUID(),paid:true,created_at:timestamp,net_amount:500,currency:'usd',metadata};
    await signed('polar',{type:'order.paid',timestamp,data:order});
    const payment = {id:'pay_1234567890',amount:500,currency:'USD',notes:metadata};
    await signed('razorpay',{event:'payment.captured',payload:{payment:{entity:payment}}});
    expect((await get('overview')).current).toMatchObject({payments:5,revenue:4000});
    expect(Object.keys((await request(path,'GET')).verified).sort()).toEqual(['dodo','polar','razorpay','stripe']);
    await signed('polar',{type:'order.refunded',timestamp,data:{...order,refunded_amount:100}});
    await signed('dodo',{type:'refund.succeeded',data:{payment_id:'payment1',refund_id:'refund1',amount:100,currency:'USD'}});
    await signed('razorpay',{event:'refund.processed',payload:{refund:{entity:{id:'rfnd_12345678',payment_id:payment.id,amount:100,currency:'USD'}}}});
    expect((await get('overview')).current.revenue).toBe(3700);
    await request('/api/v1/bots','POST',{url:event.u,user_agent:'Googlebot/2.1'},server);
    const reports = await Promise.all(['overview?compare=previous','pages?limit=1','sources','countries','devices','goals',
      'funnels','bots','revenue','realtime','verify'].map(read));
    expect(reports[0]).toMatchObject({current:{visitors:1,pageviews:2},previous:{visitors:0}});
    expect(reports[1].current).toHaveLength(1);
    expect(reports[5].current[0]).toMatchObject({ label: 'signup', completions: 1 });
    expect(reports[6].current[0].steps[1]).toMatchObject({visitors:1,conversion:1,dropOff:0});
    expect(reports[7].current[0].requests).toBe(1);
    expect(reports[8].current.revenue).toBe(3700);
    expect((await app.request(cli+'revenue',{headers:traffic})).status).toBe(403);
    for (const name of ['overview','goals','pages','sources','countries','devices']) {
      const data = await request(cli+name+'?compare=previous','GET',undefined,traffic);
      expect(JSON.stringify(data)).not.toMatch(/revenue|payments|customers|conversionRate/i);
      if (name === 'overview') expect(data.current.visitors).toBe(1);
    }
    expect(reports[9].online).toBe(1);
    expect(reports[10].lastPageview).toBeGreaterThan(0);
    expect(JSON.stringify(reports)).not.toMatch(/alice@example|visitor_123|session_123|api_key|share_token|webhook_secret/);
    await pageview({...event,ck:1,w:preview.id});
    const hour = 3_600_000;
    const ts = Date.now() - 36 * hour;
    const batch = {
      earliestTs:ts,visitors:[{id:'v_df_test',first_seen:ts}],
      sessions:[{id:'s_df_test',visitor_id:'v_df_test',started_at:ts,last_seen_at:ts,duration:0,pageviews:1,goals:0,
        hostname:'example.test',entry_page:'/imported',exit_page:'/imported',source:'Direct',channel:'Direct'}],
      events:[{visitor_id:'v_df_test',session_id:'s_df_test',ts,type:'pageview',path:'/imported'}],
      payments:[{id:'imported',ts,amount:200,kind:'payment',currency:'USD',visitor_id:'v_df_test',session_id:'s_df_test'}],
    };
    const imported = path+'/import/datafast';
    for (let i=0;i<2;i++) await request(imported,'POST',batch);
    const overview = await get('overview');
    expect(overview.current).toMatchObject({visitors:2,pageviews:3,revenue:3900});
    expect(overview.series[0]).not.toHaveProperty('prevVisitors');
    const comparison = await get('overview?period=24h&compare=1');
    expect(comparison.previousRange).toEqual({from:comparison.range.from - 24 * hour, to:comparison.range.from});
    expect(comparison.previous).toMatchObject({visitors:1,pageviews:1,revenue:200});
    expect(comparison.series).toContainEqual(expect.objectContaining({prevVisitors:1,prevRevenue:200}));
    expect(comparison.current).toMatchObject({visitors:1,pageviews:2,revenue:3700});
    expect((await get('breakdown?dim=page')).find((r:{label:string})=>r.label==='/imported').pageviews).toBe(1);
    await request(imported,'DELETE');
    expect((await get('overview')).current).toMatchObject({visitors:1,pageviews:2,revenue:3700});
    expect((await get('bots')).total.requests).toBe(1);
    for (const filter of ['bot_names', 'page_paths']) {
      expect((await get('bots?' + filter + '=%5B%5D')).total.requests).toBe(0);
    }
    expect((await get('breakdown?dim=page&filters='+encodeURIComponent(JSON.stringify({goal:'signup'})))).length).toBe(2);
    const empty = await get('overview?period=24h&compare=1');
    expect(empty.previous.visitors).toBe(0);
    expect(empty.series.every((point:{prevVisitors:number;prevRevenue:number}) =>
      point.prevVisitors === 0 && point.prevRevenue === 0)).toBeTrue();
    expect((await get('overview?period=24h')).series.some((point:{visitors:number})=>point.visitors===1)).toBeTrue();
    const {share_token} = await request(path+'/share','POST',{enabled:true});
    const link = '/api/share/'+share_token;
    for (const part of ['/site','/overview','/realtime']) {
      const data = JSON.stringify(await request(link+part,'GET',undefined,{}));
      for (const value of [secret,api_key,event.vid,event.sid,sale.email,sale.transaction_id]) expect(data.includes(value)).toBeFalse();
    }
    await request(path+'/share','POST',{enabled:false});
    expect((await app.request(link+'/site')).status).toBe(404);
    const rotated = await request(path+'/rotate-key','POST');
    expect(rotated.api_key === api_key).toBeFalse();
    expect((await get('key')).api_key === rotated.api_key).toBeTrue();
    expect((await app.request('/api/v1/payments',{method:'POST',headers:server,body:JSON.stringify(sale)})).status).toBe(401);
    await request(path,'DELETE');
    expect(await request(base,'GET')).toHaveLength(1);
  } finally {
    await helpers.deleteUser(owner.id);
    await helpers.deleteUser(guest.id);
  }
},180000);
