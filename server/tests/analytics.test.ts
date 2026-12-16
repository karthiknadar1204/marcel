import { createHash, createHmac } from 'node:crypto';
import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { analyticsDb } from '../src/analytics/database';
import { projects } from '../src/models';

test('analytics requires a Marcel session',async () => {
  const path = `/api/projects/${crypto.randomUUID()}/analytics/sites`;
  expect((await app.request(path)).status).toBe(401);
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
    const site = await request(base,'POST',{...input,environment:'production'});
    const preview = await request(base,'POST',{...input,environment:'preview'});
    expect(site.api_key).toBeUndefined();
    const path = base+'/'+site.id;
    const get = (url:string) => request(path+'/'+url,'GET');
    const {api_key} = await get('key');
    const server = {authorization:'Bearer '+api_key};
    const event = {w:site.id,u:'https://example.test/?utm_source=test',vid:'visitor_123',sid:'session_123',t:'pageview'};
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
    await Promise.all(['customers','visitors','visitors/'+event.vid,'bots','realtime','pending-payments','tokens','push/subscriptions',
      'breakdown?dim=source','breakdown?dim=goal','overview?filters='+encodeURIComponent(JSON.stringify({goal:'signup'}))].map(get));
    const funnel = await request(path+'/funnels','POST',{name:'Conversion',steps:[{type:'page',value:'/'},{type:'goal',value:'signup'}]});
    expect((await get('funnels/'+funnel.id+'/stats'))[1].visitors).toBe(1);
    await request(path+'/notes','POST',{text:'Release',date:new Date().toISOString().slice(0,10)});
    const secret = crypto.randomUUID();
    const standard = 'whsec_'+btoa(secret);
    const saved = await request(path,'PATCH',{stripe_webhook_secret:secret, dodo_webhook_secret:standard,
      polar_webhook_secret:standard, razorpay_webhook_secret:secret});
    expect(saved.stripe_webhook_secret).toBe('••••••••');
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
    await pageview({...event,ck:1,w:preview.id});
    const grant = await request(path+'/tokens','POST',{name:'Test'});
    const rpc = {id:1,jsonrpc:'2.0',method:'tools/call',params:{name:'list_sites',arguments:{}}};
    const tools = await request('/mcp','POST',rpc,{authorization:'Bearer '+grant.token,'content-type':'application/json'});
    expect(JSON.stringify(tools.result).includes(site.id)).toBeTrue();
    expect(JSON.stringify(tools.result).includes(preview.id)).toBeFalse();
    await request(path+'/tokens/'+grant.id,'DELETE');
    expect((await app.request('/mcp',{method:'POST',headers:{authorization:'Bearer '+grant.token},body:JSON.stringify(rpc)})).status).toBe(401);
    const redirect_uri = 'http://localhost:3456/complete';
    const {client_id} = await request('/oauth/register','POST',{client_name:'Analytics integration test',redirect_uris:[redirect_uri]},{});
    try {
      const code_verifier = crypto.randomUUID() + crypto.randomUUID();
      const code_challenge = createHash('sha256').update(code_verifier).digest('base64url');
      const form = new URLSearchParams({client_id,redirect_uri,code_challenge,code_challenge_method:'S256',
        response_type:'code',decision:'allow',site:site.id});
      const browserHeaders = new Headers(headers);
      browserHeaders.set('content-type','application/x-www-form-urlencoded');
      const consent = await app.request('/oauth/authorize',{method:'POST',headers:browserHeaders,body:form.toString()});
      expect(consent.status).toBe(302);
      const code = new URL(consent.headers.get('location')!).searchParams.get('code')!;
      async function exchange(values:Record<string,string>) {
        const response = await app.request('/oauth/token',{method:'POST',
          headers:{'content-type':'application/x-www-form-urlencoded'},
          body:new URLSearchParams({client_id,...values}).toString()});
        expect(response.ok).toBeTrue();
        return response.json();
      }
      const authorized = await exchange({grant_type:'authorization_code',code,code_verifier,redirect_uri});
      const refreshed = await exchange({grant_type:'refresh_token',refresh_token:authorized.refresh_token});
      const response = await request('/mcp','POST',rpc,{authorization:'Bearer '+refreshed.access_token,'content-type':'application/json'});
      expect(JSON.stringify(response.result).includes(site.id)).toBeTrue();
      expect(JSON.stringify(response.result).includes(preview.id)).toBeFalse();
      const [oauthGrant] = await get('tokens');
      await request(path+'/tokens/'+oauthGrant.id,'DELETE');
    } finally {
      await analyticsDb.prepare('DELETE FROM analytics_oauth_clients WHERE id = ?').bind(client_id).run();
    }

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
    await request(path+'/rotate-key','POST');
    expect((await app.request('/api/v1/payments',{method:'POST',headers:server,body:JSON.stringify(sale)})).status).toBe(401);
    await request(path,'DELETE');
    expect(await request(base,'GET')).toHaveLength(1);
  } finally {
    await helpers.deleteUser(owner.id);
    await helpers.deleteUser(guest.id);
  }
},180000);
