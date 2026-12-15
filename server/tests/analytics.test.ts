import { expect, test } from 'bun:test';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import app from '../src/app';
import { auth } from '../src/config/auth';
import { db } from '../src/config/db';
import { projects } from '../src/models';

test('analytics requires a Marcel session',async () => {
  const path = `/api/projects/${crypto.randomUUID()}/analytics/sites`;
  expect((await app.request(path)).status).toBe(401);
});

test.skipIf(!process.env.TEST_ANALYTICS)('project analytics lifecycle, attribution and privacy', async () => {
  const { test: helpers } = await betterAuth({ ...auth.options, plugins: [testUtils()] }).$context;
  const create = async () => helpers.saveUser(helpers.createUser({ email: `${crypto.randomUUID()}@example.test` }));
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
    const saved = await request(path,'PATCH',{stripe_webhook_secret:secret});
    expect(saved.stripe_webhook_secret).toBe('••••••••');
    expect((await app.request('/api/webhooks/stripe/'+site.id,{method:'POST',body:'{}'})).ok).toBeFalse();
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
