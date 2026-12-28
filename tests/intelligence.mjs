import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const bundleDir = process.env.BIO_INTELLIGENCE_TEST_BUNDLE;
assert.ok(bundleDir, 'Execute sh tests/intelligence.sh');
const { accountRoute, recordSiteUsage } = await import(pathToFileURL(join(bundleDir, 'accounts.mjs')).href);
const sqlite = new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON; CREATE TABLE rate_limits (key TEXT PRIMARY KEY,hits INTEGER,expires_at INTEGER);');
for (const file of ['0011_discover_reports.sql','0012_member_accounts.sql','0013_account_email.sql','0014_intelligence_progress.sql','0015_intelligence_cycles.sql','0016_intelligence_academy.sql','0017_intelligence_consulting.sql','0018_intelligence_mentoring.sql','0019_intelligence_cycle_track.sql','0020_intelligence_academy_certificate.sql','0021_intelligence_consulting_initiatives.sql','0022_intelligence_consulting_measurements.sql','0023_intelligence_consulting_measurement_history.sql','0024_intelligence_consulting_reviews.sql','0025_intelligence_consulting_discovery_link.sql','0026_intelligence_mentoring_assessment.sql','0027_intelligence_mentoring_simulation.sql','0028_intelligence_mentoring_requests.sql','0029_intelligence_knowledge_editorial.sql','0030_intelligence_lab_history.sql'])
  sqlite.exec(readFileSync('worker/migrations/' + file, 'utf8'));
function statement(sql, values = []) {
  return {
    bind: (...values) => statement(sql, values),
    first: async () => sqlite.prepare(sql).get(...values) ?? null,
    run: async () => ({meta: sqlite.prepare(sql).run(...values)}),
    all: async () => ({results: sqlite.prepare(sql).all(...values)}),
  };
}
const DB = {
  prepare(sql, values = []) {
    return {
      ...statement(sql, values),
      bind: (...params) => DB.prepare(sql, params),
      write: /^(UPDATE|DELETE|INSERT)\b/.test(sql),
    };
  },
  async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results = [];
      for (const item of statements) results.push(await (item.write ? item.run() : item.all()));
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  },
};
const origin='https://bioia.example.test';
const env={DB,SITE_ORIGIN:origin,RATE_SECRET:'isolated-seed-for-testing-only-123456789',BREVO_KEY:'mock',BREVO_SENDER:'contato@example.test',DISCOVER_OWNER_EMAIL:'biologiadaia@gmail.com'};
const mail=[];
globalThis.fetch=async (url,opts)=>{
  assert.equal(new URL(url).hostname,'api.brevo.com');
  mail.push(JSON.parse(opts.body));
  return new Response(null,{status:201});
};
async function call(route, payload, cookie, suppliedOrigin=origin, extraHeaders={}) {
  const url=new URL('/api/account/'+route,origin);
  const request=new Request(url,{method:payload===undefined?'GET':'POST',
    headers:{origin:suppliedOrigin,'content-type':'application/json',...(cookie?{cookie}:{}),...extraHeaders},
    body:payload===undefined?undefined:JSON.stringify(payload)});
  try { return await accountRoute(request,env,url); }
  catch(error) { if(!error.status) throw error; return new Response(null,{status:error.status}); }
}
const email='biologiadaia@gmail.com', password='senha de teste forte', next='outra senha de teste';
const cookie = r => r.headers.get('Set-Cookie').split(';')[0];
const token = () => new URLSearchParams(new URL(mail.at(-1).textContent.match(/https:\/\/[^\s]+/)[0]).hash.slice(1)).get('token');
assert.equal((await call('overview')).status,401);
assert.equal((await call('register',{name:'Admin Teste',email,password,privacy:true,role:'admin'})).status,201);
assert.equal(sqlite.prepare('SELECT role FROM member_accounts').get().role,'member');
assert.equal((await call('login',{email,password})).status,403);
const verification=token();
assert.equal((await call('verify-email',{token:verification,password:next})).status,400);
assert.equal((await call('verify-email',{token:verification,password})).status,200);
assert.equal((await call('verify-email',{token:verification,password})).status,400);
const session=cookie(await call('login',{email,password}));
assert.equal((await call('overview',undefined,session)).status,403);
assert.equal((await call('reports',undefined,session)).status,403);
assert.equal((await call('activate-admin',{},session)).status,401);
assert.equal((await call('request-reset',{email})).status,200);
const reset=token();
assert.equal((await call('reset-password',{token:reset,password:next})).status,200);
assert.equal((await call('reset-password',{token:reset,password})).status,400);
assert.equal((await (await call('session',undefined,session)).json()).account,null);
assert.equal((await call('login',{email,password})).status,401);
const newSession=cookie(await call('login',{email,password:next}));
sqlite.exec("UPDATE member_accounts SET role='admin'");
for(const event of ['view','livro']){
  const r=await recordSiteUsage(new Request(origin+'/api/site-usage',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({path:'/',event})}),env);
  assert.equal(r.status,204);
}
sqlite.exec("CREATE TABLE orders (id TEXT,email TEXT,product TEXT,payment_status TEXT,delivery_status TEXT,created_at INTEGER); INSERT INTO orders VALUES('owned','biologiadaia@gmail.com','book','paid','sent',123),('other','other@example.test','book','paid','sent',124)");
assert.equal((await call('orders')).status,401);
const orders=await (await call('orders',undefined,newSession)).json();
assert.deepEqual(orders.orders.map(order=>order.id),['owned']);
const result=await (await call('overview',undefined,newSession)).json();
assert.equal(result.usage.length,2);
const timestamp=Math.floor(Date.now()/1000);
const insertMonitoring=sqlite.prepare(`INSERT INTO discover_reports
  (id,grant_key,name,email,track,questionnaire_version,privacy_version,answers,scores,created_at,status,updated_at)
  VALUES (?,?,?,'painel@example.test','individual','v1','v1','{}',?,?,?,?)`);
for (const [id,scores,state,when] of [
  ['dashboard-1','{"total":0,"scores":[]}','screen_complete',timestamp],
  ['dashboard-2','{"overall":80,"results":[]}','screen_complete',timestamp],
  ['dashboard-3','{}','screen_pending',timestamp],
  ['dashboard-4','inválido','sent',timestamp],
  ['dashboard-5','{"total":60}','screen_complete',timestamp-120*86400],
]) insertMonitoring.run(id,id,'Conta fictícia do painel',scores,when,state,when);
const dashboardShort=await (await call('overview?days=30',undefined,newSession)).json();
assert.deepEqual(dashboardShort.discovery,[{track:'individual',reports:4,people:1,screenComplete:2,screenPending:1,scored:2,scoreAverage:40}]);
assert.equal(dashboardShort.discoveryDaily[0].reports,4);
const dashboardLong=await (await call('overview?days=180',undefined,newSession)).json();
assert.equal(dashboardLong.discovery[0].reports,5);
assert.equal((await (await call('reports?days=30',undefined,newSession)).json()).reports.length,4);
assert.equal((await (await call('reports?days=365',undefined,newSession)).json()).reports.length,5);
assert.equal((await call('reports?days=4',undefined,newSession)).status,400);
sqlite.exec("DELETE FROM discover_reports WHERE id LIKE 'dashboard-%'");

assert.equal((await call('reports',undefined,newSession)).status,200);
assert.equal((await call('logout',{},newSession,'https://other.example.test')).status,403);
assert.equal((await call('logout',{},newSession)).status,200);
assert.equal((await call('overview',undefined,newSession)).status,401);
console.log('Cadastro, verificação, replay, recuperação, RBAC, métricas, origem e logout passaram.');
const {onRequest}=await import(pathToFileURL(join(bundleDir, 'middleware.mjs')).href);
assert.equal((await call('intelligence/scenario')).status,404);
env.MODE='local';
env.INTELLIGENCE_PREVIEW='true';
assert.equal((await call('intelligence/scenario')).status,401);
const liveCookie=cookie(await call('login',{email,password:next}));
const report=await (await call('intelligence/scenario',undefined,liveCookie)).json();
assert.equal(report.name,'Grupo Aurora');
assert.equal(report.indicators[0].current,32);
assert.equal(report.demo,true);
assert.equal(report.aiAvailable,false);
const inputs={itemId:'governanca',perspective:'Executiva'};
assert.equal((await call('intelligence/explain',inputs,liveCookie,'https://external.example.test')).status,403);
assert.equal((await call('intelligence/explain',{...inputs,itemId:'relatorio-alheio'},liveCookie)).status,404);
for(const perspective of report.perspectives){
 const explanation=await (await call('intelligence/explain',{...inputs,perspective},liveCookie)).json();
 assert.equal(explanation.mode,'editorial');
 assert.equal(explanation.reference.id,'aurora-fixture-v1');
 assert.equal(explanation.scenarioVersion,'aurora-1');
}
env.INTELLIGENCE_OPENAI_KEY='fixture-not-a-real-key';
const priorFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 assert.equal(new URL(url).hostname,'api.openai.com');
 assert.ok(!options.body.includes(email) && !options.body.includes(liveCookie));
 const payload=JSON.parse(options.body);
 assert.equal(payload.store,false);
 assert.equal(payload.max_completion_tokens,320);
 assert.equal(options.redirect,'error');
 const context=JSON.parse(payload.messages[1].content);
 assert.deepEqual(Object.keys(context).sort(),['action','context','lens','perspective','risk']);
 assert.match(context.context,/32\/100/);
 assert.match(context.lens,/objetivos e aos critérios/);
 return Response.json({choices:[{message:{content:'{"explanation":"Explicação de teste","action":"Ação de teste","risk":"Risco de teste"}'}}],usage:{total_tokens:42}});
};
const draft=await (await call('intelligence/explain',{...inputs,privateNotes:'texto X',tool:'write'},liveCookie)).json();
assert.equal(draft.mode,'ai'); assert.equal(draft.totalTokens,42);
assert.equal(draft.routing.specialist.id,'strategy');
assert.equal(draft.routing.product,'Discovery');
globalThis.fetch=async()=>new Response(null,{status:503});
assert.equal((await (await call('intelligence/explain',inputs,liveCookie)).json()).mode,'unavailable');
const resultResponse = draft => Response.json({choices:[{message:{content:JSON.stringify(draft)}}],usage:{total_tokens:-123}});
const validDraft={explanation:'Explicação',action:'Ação',risk:'Risco'};
for(const response of [
 () => new Response('x'.repeat(17_000),{status:200}),
 () => resultResponse({...validDraft, tool:'write'}),
 () => resultResponse({...validDraft, risk:'x'.repeat(801)}),
]){
 globalThis.fetch=async()=>response();
 assert.equal((await (await call('intelligence/explain',inputs,liveCookie)).json()).mode,'unavailable');
}
globalThis.fetch=async()=>resultResponse(validDraft);
assert.equal((await (await call('intelligence/explain',inputs,liveCookie)).json()).totalTokens,null);
globalThis.fetch=async()=>{throw new Error('quota should stop provider call')};
assert.equal((await call('intelligence/explain',inputs,liveCookie,origin,{'CF-Connecting-IP':'192.0.2.20'})).status,429);
globalThis.fetch=priorFetch;
delete env.INTELLIGENCE_OPENAI_KEY;

const gate = (headers={})=>onRequest({
 request:new Request(origin+'/conta/discovery-intelligence/',{headers}),
 env:{COMMERCE:{fetch:request=>accountRoute(request,env,new URL(request.url)).catch(error=>new Response(null,{status:error.status}))}},
 next:()=>new Response('fixture de página autenticada'),
});
assert.equal((await gate()).status,303);
assert.equal((await gate({cookie:liveCookie})).headers.get('cache-control'),'private, no-store');
const offlinePage=await onRequest({
  request:new Request(origin+'/conta/discovery-intelligence/'),
  env:{COMMERCE:{fetch:async()=>{throw new Error('binding offline')}}},
  next:()=>{throw new Error('private content must not be served')},
});
assert.equal(offlinePage.status,503);
assert.equal(offlinePage.headers.get('cache-control'),'private, no-store');
assert.equal(offlinePage.headers.get('referrer-policy'),'no-referrer');
assert.equal(offlinePage.headers.get('x-robots-tag'),'noindex, nofollow');
const progressRoute='intelligence/progress';
const activity={ phaseId:'inventariar', status:'active', evidence:'Inventário fictício iniciado.', revision:0 };
assert.equal((await call(progressRoute)).status,401);
assert.equal((await call(progressRoute,activity,liveCookie,'https://other.example.test')).status,403);
assert.equal((await call(progressRoute,{...activity,phaseId:'outro-cenario'},liveCookie)).status,400);
assert.equal((await call(progressRoute,{...activity,status:'inventado'},liveCookie)).status,400);
assert.equal((await call(progressRoute,{...activity,evidence:'x'.repeat(601)},liveCookie)).status,400);
assert.equal((await call(progressRoute,{...activity,status:'complete',evidence:'   '},liveCookie)).status,400);
const initial=await (await call(progressRoute,activity,liveCookie)).json();
assert.equal(initial.progress.revision,1);
assert.equal((await call(progressRoute,activity,liveCookie)).status,409);
const finish={...activity,status:'complete',revision:1,evidence:'Inventário fictício revisado.'};
const finished=await (await call(progressRoute,finish,liveCookie)).json();
assert.equal(finished.progress.revision,2);
assert.equal((await call(progressRoute,{...finish,evidence:'Versão obsoleta'},liveCookie)).status,409);
assert.deepEqual((await (await call(progressRoute,undefined,liveCookie)).json()).progress,[finished.progress]);
assert.equal((await (await call('intelligence/scenario',undefined,liveCookie)).json()).indicators[0].current,32);

const second='second@example.test';
assert.equal((await call('register',{name:'Segunda Conta',email:second,password,privacy:true})).status,201);
assert.equal((await call('verify-email',{token:token(),password})).status,200);
const secondCookie=cookie(await call('login',{email:second,password}));
assert.deepEqual((await (await call(progressRoute,undefined,secondCookie)).json()).progress,[]);
const separate=await (await call(progressRoute,{...activity,evidence:'Anotação de outra conta.',accountId:'ignored'},secondCookie)).json();
assert.equal(separate.progress.revision,1);
assert.deepEqual((await (await call(progressRoute,undefined,liveCookie)).json()).progress,[finished.progress]);
const cyclesRoute='intelligence/cycles';
assert.equal((await call(cyclesRoute)).status,401);
const bank=await (await call(cyclesRoute,undefined,liveCookie)).json();
assert.equal(bank.questions.flatMap(group=>group.items).length,15);
const makeAnswers=value=>Object.fromEntries(bank.questions.flatMap(group=>group.items.map(({id})=>[id,value])));
const cycle={id:crypto.randomUUID(),questionnaireVersion:bank.questionnaireVersion,scoringVersion:bank.scoringVersion,answers:makeAnswers('2')};
assert.equal((await call(cyclesRoute,cycle,liveCookie,'https://other.example.test')).status,403);
assert.equal((await call(cyclesRoute,{...cycle,answers:{}},liveCookie)).status,400);
assert.equal((await call(cyclesRoute,{...cycle,scoringVersion:'old'},liveCookie)).status,409);
const calculated=(await (await call(cyclesRoute,cycle,liveCookie)).json()).cycle;
assert.equal(calculated.result.total,50);
assert.ok(calculated.result.dimensions.every(item=>
  item.score===50 && item.valid===5 && item.strengths.length===0 && item.recommendations.length===2));
assert.deepEqual((await (await call(cyclesRoute,cycle,liveCookie)).json()).cycle,calculated);
assert.equal((await call(cyclesRoute,{...cycle,answers:makeAnswers('1')},liveCookie)).status,409);
const nextCycle={...cycle,id:crypto.randomUUID(),answers:makeAnswers('3')};
const newer=(await (await call(cyclesRoute,nextCycle,liveCookie)).json()).cycle;
assert.equal(newer.result.total,75);
assert.ok(newer.result.dimensions.every(item=>item.strengths.length===2));
assert.equal(newer.result.total-calculated.result.total,25);
const exportRoute=cyclesRoute+'/export?id='+newer.id;
assert.equal((await call(exportRoute)).status,401);
assert.equal((await call(exportRoute,undefined,secondCookie)).status,404);
assert.equal((await call(cyclesRoute+'/export?id=invalid',undefined,liveCookie)).status,400);
const exported=await call(exportRoute,undefined,liveCookie);
assert.match(exported.headers.get('content-disposition'),/attachment/);
assert.equal(exported.headers.get('cache-control'),'private, no-store');
const csv=await exported.text();
assert.match(csv,/Grupo Aurora · demonstração fictícia/);
assert.match(csv,/"Nota geral \/100";"75"/);
assert.doesNotMatch(csv,/example\.test|Inventário fictício revisado\./);
const priority=(await (await call(cyclesRoute,undefined,liveCookie)).json()).recommendation;
assert.equal(priority.phaseId,'inventariar');
assert.deepEqual(priority.tiedDimensions,['Inteligência','Organização']);
assert.equal(priority.partial,false);
const focusedAnswers=makeAnswers('4');
for(const key of Object.keys(focusedAnswers)) if(key.startsWith('intelligence-')) focusedAnswers[key]='1';
assert.equal((await call(cyclesRoute,{...cycle,id:crypto.randomUUID(),answers:focusedAnswers},liveCookie)).status,200);
const focused=(await (await call(cyclesRoute,undefined,liveCookie)).json()).recommendation;
assert.equal(focused.phaseId,'controlar');
assert.equal(focused.score,25);
const insufficient=(await (await call(cyclesRoute,{...cycle,id:crypto.randomUUID(),answers:makeAnswers('na')},liveCookie)).json()).cycle;
assert.equal(insufficient.result.total,null);
assert.ok(insufficient.result.dimensions.every(item=>item.score===null && item.valid===0));
assert.deepEqual((await (await call(cyclesRoute,undefined,liveCookie)).json()).cycles.filter(item=>item.id!==insufficient.id && item.result.total!==75 || item.id===newer.id).map(item=>item.id).at(-1),calculated.id);
assert.equal((await (await call(cyclesRoute,undefined,liveCookie)).json()).recommendation,null);
assert.deepEqual((await (await call(cyclesRoute,undefined,secondCookie)).json()).cycles,[]);
assert.equal((await (await call('intelligence/scenario',undefined,liveCookie)).json()).indicators[0].current,32);
const knowledge='intelligence/knowledge';
assert.equal((await call(knowledge)).status,401);
assert.equal((await call(knowledge+'?dimension=invalid',undefined,liveCookie)).status,400);
assert.equal((await call(knowledge+'?kind=invalid',undefined,liveCookie)).status,400);
assert.equal((await call(knowledge+'?q='+'x'.repeat(101),undefined,liveCookie)).status,400);
const catalog=(await (await call(knowledge,undefined,liveCookie)).json()).references;
assert.equal(catalog.length,6);
assert.equal(catalog.find(item=>item.id==='bioia-livro').href,'https://biologiadaia.com.br/livro/');
const filtered=(await (await call(knowledge+'?q=principios&dimension=base&kind=externa',undefined,liveCookie)).json()).references;
assert.deepEqual(filtered.map(item=>item.id),['oecd-principles']);
const empty=(await (await call(knowledge+'?q=termo-inexistente',undefined,liveCookie)).json()).references;
assert.deepEqual(empty,[]);
const doc={action:'save',id:crypto.randomUUID(),title:'Inventário fictício do Grupo Aurora',publisher:'BIO-IA — teste',
  dimension:'base',content:'Ficticioplano: registre finalidade, responsável e critério de revisão do inventário.',audience:'admin',status:'draft',revision:0};
const documentRoute=knowledge+'?document='+doc.id;
assert.equal((await call(knowledge,doc,secondCookie)).status,403);
assert.equal((await call(knowledge,doc,liveCookie,'https://outside.example.test')).status,403);
assert.equal((await call(knowledge,{...doc,status:'published'},liveCookie)).status,400);
assert.equal((await call(knowledge,doc,liveCookie)).status,200);
assert.equal((await call(knowledge+'?editorial=1',undefined,secondCookie)).status,403);
assert.equal((await call(documentRoute,undefined,liveCookie)).status,404);
const question={action:'ask',question:'Ficticioplano'};
assert.equal((await (await call(knowledge,question,liveCookie)).json()).mode,'insufficient');
const published={...doc,revision:1,status:'published'};
assert.equal((await call(knowledge,published,liveCookie)).status,200);
assert.equal((await call(knowledge,published,liveCookie)).status,409);
assert.equal((await call(documentRoute,undefined,secondCookie)).status,404);
assert.equal((await (await call(knowledge,question,secondCookie)).json()).mode,'insufficient');
const adminAnswer=(await (await call(knowledge,question,liveCookie)).json());
assert.deepEqual(adminAnswer.citations.map(item=>item.id),[doc.id]);
assert.equal((await (await call(documentRoute,undefined,liveCookie)).json()).document.revision,2);
const contextReferences={itemId:'inventario',perspective:'Técnica',intent:'references',isAdmin:true};
env.INTELLIGENCE_OPENAI_KEY='fixture-not-a-real-key';
let providerCalledForReferences=false;
globalThis.fetch=async()=>{providerCalledForReferences=true; throw new Error('Referências devem usar a biblioteca local');};
const authorizedRefs=(await (await call('intelligence/explain',contextReferences,liveCookie)).json()).evidence;
assert.equal(authorizedRefs.citations.find(item=>item.id===doc.id)?.revision,2);
assert.match(authorizedRefs.citations.find(item=>item.id===doc.id).href,/knowledge\/\?document=/);
const memberRefs=(await (await call('intelligence/explain',contextReferences,secondCookie)).json()).evidence;
assert.ok(!memberRefs.citations.some(item=>item.id===doc.id));
assert.equal(providerCalledForReferences,false);
globalThis.fetch=priorFetch;
delete env.INTELLIGENCE_OPENAI_KEY;
assert.equal((await call(knowledge,{...published,revision:2,audience:'member'},liveCookie)).status,200);
assert.equal((await (await call(knowledge,question,secondCookie)).json()).citations[0].publisher,doc.publisher);
assert.equal((await call(documentRoute,undefined,secondCookie)).status,200);
assert.equal((await call(knowledge,{...published,status:'archived',revision:3},liveCookie)).status,200);
assert.equal((await call(documentRoute,undefined,secondCookie)).status,404);
assert.equal((await (await call(knowledge,question,liveCookie)).json()).mode,'insufficient');
assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM intelligence_knowledge_revision WHERE document_id=?').get(doc.id).n,4);
assert.ok((await (await call(knowledge,{action:'ask',question:'Como gerenciar riscos de IA?'},secondCookie)).json()).citations.some(item=>item.id==='nist-ai-rmf'));

const academy='intelligence/academy';
assert.equal((await call(academy)).status,401);
const trail=await (await call(academy,undefined,liveCookie)).json();
assert.equal(trail.demo,true);
assert.equal(trail.lessons.length,3);
assert.ok(trail.lessons.every(lesson=>!lesson.complete && !('correct' in lesson) && !('feedback' in lesson)));
const attempt={lessonId:'inventario',optionId:'ferramenta',trailVersion:trail.version};
assert.equal((await call(academy,attempt,liveCookie,'https://evil.example.test')).status,403);
assert.equal((await call(academy,{...attempt,optionId:'invalid'},liveCookie)).status,400);
assert.equal((await call(academy,{...attempt,trailVersion:'old'},liveCookie)).status,409);
assert.equal((await (await call(academy,attempt,liveCookie)).json()).correct,false);
assert.equal((await (await call(academy,undefined,liveCookie)).json()).lessons[0].complete,false);
const correct={...attempt,optionId:'finalidade'};
assert.equal((await (await call(academy,correct,liveCookie)).json()).correct,true);
assert.equal((await (await call(academy,correct,liveCookie)).json()).correct,true);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM intelligence_academy_completion').get().n,1);
assert.equal((await (await call(academy,undefined,liveCookie)).json()).lessons[0].complete,true);
assert.ok((await (await call(academy,undefined,secondCookie)).json()).lessons.every(lesson=>!lesson.complete));
assert.equal((await (await call('intelligence/scenario',undefined,liveCookie)).json()).indicators[0].current,32);
const lab='intelligence/lab';
assert.equal((await call(lab)).status,401);
const labCatalog=await (await call(lab,undefined,liveCookie)).json();
assert.equal(labCatalog.demo,true);
assert.equal(labCatalog.cases.length,3);
for (const scenario of labCatalog.cases) {
  assert.equal(scenario.options.length,3);
  const outcomes=[];
  for (const option of scenario.options) {
    assert.deepEqual(Object.keys(option),['id','label']);
    const input={caseId:scenario.id,optionId:option.id,scenarioVersion:labCatalog.version};
    const response=await call(lab,input,liveCookie);
    assert.equal(response.status,200);
    const outcome=await response.json();
    assert.equal(outcome.demo,true);
    assert.equal(outcome.reference.id,'aurora-roadmap-v1');
    assert.ok(outcome.option.risk && outcome.option.evidence);
    outcomes.push(outcome.option.result);
  }
  assert.equal(new Set(outcomes).size,3);
}
const labInput={caseId:'triagem',optionId:'piloto',scenarioVersion:labCatalog.version};
assert.equal((await call(lab,{...labInput,optionId:'reavaliar'},liveCookie)).status,400);
assert.equal((await call(lab,{...labInput,scenarioVersion:'old'},liveCookie)).status,409);
assert.equal((await call(lab,labInput,liveCookie,'https://other.example.test')).status,403);
assert.equal((await (await call('intelligence/scenario',undefined,liveCookie)).json()).indicators[0].current,32);
const consulting='intelligence/consulting';
assert.equal((await call(consulting)).status,401);
const mockPlan=await (await call(consulting,undefined,liveCookie)).json();
assert.equal(mockPlan.demo,true);
assert.equal(mockPlan.draft,null);
assert.ok(mockPlan.proposals.every(proposal=>proposal.owner && proposal.evidence && proposal.acceptance));
const draftInput={phaseId:'controlar',objective:'Validar a revisão dos chamados fictícios.',revision:0,planVersion:mockPlan.version};
assert.equal((await call(consulting,{...draftInput,objective:'Curto'},liveCookie)).status,400);
assert.equal((await call(consulting,{...draftInput,phaseId:'outro'},liveCookie)).status,400);
assert.equal((await call(consulting,{...draftInput,planVersion:'old'},liveCookie)).status,409);
assert.equal((await call(consulting,draftInput,liveCookie,'https://other.example.test')).status,403);
const savedPlan=(await (await call(consulting,draftInput,liveCookie)).json()).draft;
assert.equal(savedPlan.revision,1);
assert.equal((await call(consulting,draftInput,liveCookie)).status,409);
assert.equal((await (await call(consulting,undefined,secondCookie)).json()).draft,null);
const edited=await (await call(consulting,{...draftInput,revision:1,objective:'Testar os critérios de parada e revisão.'},liveCookie)).json();
assert.equal(edited.draft.revision,2);
assert.deepEqual((await (await call(consulting,undefined,liveCookie)).json()).draft,edited.draft);
const mentoring='intelligence/mentoring';
assert.equal((await call(mentoring)).status,401);
const mentoringCatalog=await (await call(mentoring,undefined,liveCookie)).json();
assert.equal(mentoringCatalog.demo,true);
assert.equal(mentoringCatalog.plan,null);
assert.ok(mentoringCatalog.competencies.every(item=>new Set(Object.values(item.practice)).size===3));
const pdi={competencyId:'review',confidence:'practicing',goal:'Praticar revisão humana no piloto fictício.',stage:'planned',reflection:'',revision:0,planVersion:mentoringCatalog.version};
assert.equal((await call(mentoring,{...pdi,confidence:'invalid'},liveCookie)).status,400);
assert.equal((await call(mentoring,{...pdi,stage:'reviewed'},liveCookie)).status,400);
assert.equal((await call(mentoring,{...pdi,planVersion:'old'},liveCookie)).status,409);
assert.equal((await call(mentoring,pdi,liveCookie,'https://other.example.test')).status,403);
const mentoringSaved=(await (await call(mentoring,pdi,liveCookie)).json()).plan;
assert.equal(mentoringSaved.revision,1);
assert.equal((await call(mentoring,pdi,liveCookie)).status,409);
assert.equal((await (await call(mentoring,undefined,secondCookie)).json()).plan,null);
const mentoringUpdated=(await (await call(mentoring,{...pdi,revision:1,stage:'reviewed',reflection:'Identifiquei o ponto de revisão e o critério de parada.'},liveCookie)).json()).plan;
assert.equal(mentoringUpdated.stage,'reviewed');
assert.equal(mentoringUpdated.revision,2);
assert.deepEqual((await (await call(mentoring,undefined,liveCookie)).json()).plan,mentoringUpdated);
assert.equal((await (await call('intelligence/scenario',undefined,liveCookie)).json()).indicators[0].current,32);
const hub='intelligence/hub';
assert.equal((await call(hub)).status,401);
const firstHub=(await (await call(hub,undefined,liveCookie)).json());
assert.equal(firstHub.demo,true);
assert.equal(firstHub.discovery.total,null);
assert.match(firstHub.next.title,/Completar/);
assert.deepEqual(firstHub.roadmap,{completed:1,total:3});
assert.deepEqual(firstHub.academy,{completed:1,total:3});
assert.equal(firstHub.consulting.hasDraft,true);
assert.equal(firstHub.mentoring.goal,pdi.goal);
const secondHub=(await (await call(hub,undefined,secondCookie)).json());
assert.equal(secondHub.discovery,null);
assert.equal(secondHub.consulting.hasDraft,false);
assert.equal(secondHub.mentoring,null);
assert.match(secondHub.next.title,/primeiro ciclo/);
const secondCycle={...cycle,id:crypto.randomUUID(),answers:focusedAnswers};
assert.equal((await call(cyclesRoute,secondCycle,secondCookie)).status,200);
const currentHub=await (await call(hub,undefined,secondCookie)).json();
assert.match(currentHub.next.href,/#intelligence-phase-controlar$/);
assert.match(currentHub.next.why,/Inteligência/);
assert.equal(currentHub.roadmap.completed,0);
const privacy='intelligence/privacy';
assert.equal((await call(privacy)).status,401);
assert.equal((await call(privacy+'/export')).status,401);
const ownPrivacy=await (await call(privacy,undefined,liveCookie)).json();
assert.deepEqual(ownPrivacy.counts,{cycles:4,roadmap:1,academy:1,academyCertificates:0,consulting:1,consultingInitiatives:0,consultingMeasurements:0,consultingReviews:0,mentoring:1,mentoringAssessments:0,mentoringSimulations:0,mentoringRequests:0,labHistory:0});
const privacyExport=await call(privacy+'/export',undefined,liveCookie);
assert.match(privacyExport.headers.get('content-disposition'),/attachment/);
assert.equal(privacyExport.headers.get('cache-control'),'private, no-store');
const ownArchive=await privacyExport.json();
assert.equal(ownArchive.demo,true);
assert.equal(ownArchive.hasMore,false);
assert.equal(ownArchive.records.cycles.length,4);
assert.equal(ownArchive.records.roadmap[0].evidence,'Inventário fictício revisado.');
assert.ok(!JSON.stringify(ownArchive).includes(email));
const secondArchive=await (await call(privacy+'/export',undefined,secondCookie)).json();
assert.equal(secondArchive.records.roadmap[0].evidence,'Anotação de outra conta.');
assert.equal(secondArchive.records.mentoring.length,0);
assert.equal(secondArchive.records.consulting.length,0);
assert.equal((await call(privacy+'/export?page=0',undefined,liveCookie)).status,400);
assert.equal((await call(privacy+'/export?page=1.5',undefined,liveCookie)).status,400);
const secondAccountId=sqlite.prepare('SELECT id FROM member_accounts WHERE email=?').get(second).id;
sqlite.prepare(`WITH RECURSIVE numbers(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM numbers WHERE i<200)
  INSERT INTO intelligence_demo_cycles (account_id,scenario_version,cycle_id,questionnaire_version,scoring_version,answers,result,created_at)
  SELECT ?, 'aurora-1', 'fixture-'||i, 'fixture', 'fixture', '{}', '{}', 1 FROM numbers`).run(secondAccountId);
const exportPart1=await (await call(privacy+'/export?page=1',undefined,secondCookie)).json();
const exportPart2=await (await call(privacy+'/export?page=2',undefined,secondCookie)).json();
assert.equal(exportPart1.hasMore,true);
assert.equal(exportPart1.records.cycles.length,200);
assert.equal(exportPart2.hasMore,false);
assert.equal(exportPart2.records.cycles.length,1);
assert.ok(!exportPart1.records.cycles.some(item=>item.cycle_id===exportPart2.records.cycles[0].cycle_id));
const budgetWindow=Math.floor(Date.now()/600_000);
const budgetKey=createHmac('sha256',env.RATE_SECRET).update('intelligence-preview:global:'+budgetWindow).digest('hex');
sqlite.prepare('INSERT INTO rate_limits VALUES (?,60,?) ON CONFLICT(key) DO UPDATE SET hits=60')
 .run(budgetKey,(budgetWindow+1)*600);
env.INTELLIGENCE_OPENAI_KEY='fixture-not-a-real-key';
globalThis.fetch=async()=>{throw new Error('global quota should stop provider call')};
assert.equal((await call('intelligence/explain',inputs,secondCookie)).status,429);
globalThis.fetch=priorFetch;
delete env.INTELLIGENCE_OPENAI_KEY;
const legacyId=crypto.randomUUID();
const legacyResult={total:50,dimensions:calculated.result.dimensions.map(({id,title,score})=>({id,title,score}))};
sqlite.prepare(`INSERT INTO intelligence_demo_cycles(account_id,scenario_version,cycle_id,questionnaire_version,scoring_version,answers,result,created_at)
  VALUES (?,?,?,?,?,?,?,?)`).run(secondAccountId,'aurora-1',legacyId,'legacy-fixture','legacy-fixture','{}',JSON.stringify(legacyResult),1);
const legacyArchive=await (await call(cyclesRoute,undefined,secondCookie)).json();
assert.deepEqual(legacyArchive.cycles[0].result,legacyResult);
const individualHistory=cyclesRoute+'?track=individual';
assert.equal((await call(individualHistory)).status,401);
assert.equal((await call(cyclesRoute+'?track=invalid',undefined,liveCookie)).status,400);
const individualBank=await (await call(individualHistory,undefined,liveCookie)).json();
assert.equal(individualBank.track,'individual');
assert.equal(individualBank.cycles.length,0);
assert.equal(individualBank.questions.flatMap(group=>group.items).length,15);
assert.notEqual(individualBank.questions[0].items[0].label,bank.questions[0].items[0].label);
const individualInput={...cycle,id:crypto.randomUUID(),answers:Object.fromEntries(individualBank.questions.flatMap(group=>group.items.map(({id})=>[id,'3'])))};
const ownIndividual=(await (await call(individualHistory,individualInput,liveCookie)).json()).cycle;
assert.equal(ownIndividual.track,'individual');
assert.equal(ownIndividual.result.total,75);
assert.ok(ownIndividual.result.dimensions.every(item=>item.valid===5 && item.score===75));
assert.equal((await call(cyclesRoute,individualInput,liveCookie)).status,409);
const onlyIndividual=await (await call(individualHistory,undefined,liveCookie)).json();
assert.deepEqual(onlyIndividual.cycles.map(item=>item.id),[ownIndividual.id]);
assert.equal(onlyIndividual.recommendation,null);
const onlyOrganization=await (await call(cyclesRoute,undefined,liveCookie)).json();
assert.ok(onlyOrganization.cycles.every(item=>item.track==='organization'));
assert.equal(onlyOrganization.cycles.length,4);
assert.equal((await (await call(hub,undefined,liveCookie)).json()).discovery.total,null);
assert.deepEqual((await (await call(individualHistory,undefined,secondCookie)).json()).cycles,[]);
const individualExport=cyclesRoute+'/export?id='+ownIndividual.id;
assert.equal((await call(individualExport,undefined,secondCookie)).status,404);
const individualCsv=await (await call(individualExport,undefined,liveCookie)).text();
assert.match(individualCsv,/"Modalidade";"Individual"/);
assert.doesNotMatch(individualCsv,/Próxima atividade sugerida/);
const exam = { action:'assessment', trailVersion:trail.version, answers:[0,1,2,0,1] };
assert.equal((await call(academy,exam,liveCookie)).status,409);
assert.equal((await call(academy,{...exam,answers:[0]},liveCookie)).status,400);
assert.equal((await call(academy,exam,liveCookie,'https://elsewhere.example.test')).status,403);
for (const [lessonId,optionId] of [['revisao','escalonar'],['reavaliacao','comparavel']])
  assert.equal((await (await call(academy,{lessonId,optionId,trailVersion:trail.version},liveCookie)).json()).correct,true);
const fail = await (await call(academy,{...exam,answers:[0,0,0,0,1]},liveCookie)).json();
assert.equal(fail.score,60);
assert.equal(fail.certificate,null);
assert.equal(fail.feedback.filter(item=>!item.correct).length,2);
const pass = await (await call(academy,{...exam,answers:[0,1,2,0,0]},liveCookie)).json();
assert.equal(pass.score,80);
assert.equal(pass.certificate.name,'Admin Teste');
assert.deepEqual((await (await call(academy,exam,liveCookie)).json()).certificate,pass.certificate);
const persisted = await (await call(academy,undefined,liveCookie)).json();
assert.deepEqual(persisted.certificate,pass.certificate);
assert.equal(persisted.recommendation.track,'individual');
assert.ok(persisted.assessment.every(item=>!('answer' in item)));
assert.equal((await (await call(academy,undefined,secondCookie)).json()).certificate,null);
const archive = await (await call(privacy+'/export',undefined,liveCookie)).json();
assert.equal(archive.records.academyCertificates[0].certificate_id,pass.certificate.id);
const tutor = {action:'tutor',lessonId:'inventario',trailVersion:trail.version,level:'aprofundado'};
assert.equal((await (await call(academy,tutor,secondCookie)).json()).mode,'editorial');
assert.equal((await call(academy,{...tutor,level:'invalid'},secondCookie)).status,400);
env.INTELLIGENCE_OPENAI_KEY='fixture-not-a-real-key';
assert.equal((await call(academy,tutor,secondCookie)).status,429);
sqlite.prepare('DELETE FROM rate_limits WHERE key=?').run(budgetKey);
globalThis.fetch=async (_url,options)=>{
  assert.ok(!options.body.includes('PRIVATE') && !options.body.includes(secondCookie));
  assert.match(options.body,/finalidade/);
  return resultResponse(validDraft);
};
assert.equal((await (await call(academy,{...tutor,notes:'PRIVATE'},secondCookie)).json()).mode,'ai');
globalThis.fetch=async()=>new Response(null,{status:503});
assert.equal((await (await call(academy,tutor,secondCookie)).json()).mode,'unavailable');
globalThis.fetch=priorFetch;
delete env.INTELLIGENCE_OPENAI_KEY;
const video = academy+'/video';
assert.equal((await call(video,undefined,liveCookie)).status,404);
env.ACADEMY_VIDEO_KEY='fixture/approved.mp4';
env.BOOKS={
  head:async key=>key===env.ACADEMY_VIDEO_KEY ? {size:16,etag:'test',httpMetadata:{contentType:'video/mp4'}} : null,
  get:async (_key,opts)=>({body:new Uint8Array(opts.range?.length ?? 16)}),
};
assert.equal((await call(video)).status,401);
const clip = await call(video,undefined,liveCookie,origin,{Range:'bytes=0-7'});
assert.equal(clip.status,206);
assert.equal(clip.headers.get('Content-Range'),'bytes 0-7/16');
assert.equal(clip.headers.get('Cache-Control'),'private, no-store');
assert.equal((await clip.arrayBuffer()).byteLength,8);
assert.equal((await call(video,undefined,liveCookie,origin,{Range:'bytes=50-55'})).status,416);
assert.equal((await call(video,undefined,liveCookie)).status,200);
const initiative = {
  action:'initiative', id:crypto.randomUUID(), phaseId:'controlar', planVersion:mockPlan.version,
  title:'Revisar saída crítica', owner:'Equipe fictícia', priority:'high', revision:0,
  dueDate:'2027-03-01', risk:'Omissão de prazo no resumo', deliverable:'Registro de revisão',
  acceptance:'O prazo está presente e foi conferido', evidence:'', status:'planned',
};
assert.equal((await call(consulting,{...initiative,dueDate:'2027-02-30'},liveCookie)).status,400);
assert.equal((await call(consulting,{...initiative,status:'complete'},liveCookie)).status,400);
assert.equal((await call(consulting,initiative,liveCookie,'https://external.example.test')).status,403);
assert.equal((await (await call(consulting,initiative,liveCookie)).json()).initiative.revision,1);
assert.equal((await call(consulting,{...initiative,id:crypto.randomUUID(),discoveryCycleId:calculated.id},secondCookie)).status,404);
assert.equal((await call(consulting,{...initiative,id:crypto.randomUUID(),discoveryCycleId:ownIndividual.id},liveCookie)).status,404);
assert.ok((await (await call(consulting,undefined,liveCookie)).json()).discoveryCycles.some(row=>row.id===calculated.id && row.score===50));
const secondInitiative = {...initiative,id:crypto.randomUUID(),title:'Validar escalonamento',discoveryCycleId:calculated.id};
assert.equal((await (await call(consulting,secondInitiative,liveCookie)).json()).initiative.discoveryCycleId,calculated.id);
assert.equal((await (await call(consulting,{...initiative,id:secondInitiative.id,revision:1},liveCookie)).json()).initiative.discoveryCycleId,calculated.id);
assert.equal((await call(consulting,initiative,liveCookie)).status,409);
const measured = { metric:'Chamados revisados (%)', target:80, measured:0, measuredOn:'2027-03-01' };
assert.equal((await call(consulting,{...initiative,...measured,revision:1},liveCookie)).status,400);
assert.equal((await call(consulting,{...initiative,revision:1,target:80},liveCookie)).status,400);
const closeInitiative = {...initiative,...measured,revision:1,status:'complete',evidence:'Revisão registrada no caso fictício.',
  approver:'Comitê Aurora',consulted:'Equipe de dados',informed:'Liderança Aurora'};
assert.equal((await call(consulting,closeInitiative,secondCookie)).status,409);
assert.equal((await (await call(consulting,closeInitiative,liveCookie)).json()).initiative.revision,2);
assert.equal((await call(consulting,closeInitiative,liveCookie)).status,409);
assert.equal((await (await call(consulting,undefined,liveCookie)).json()).initiatives.length,2);
assert.deepEqual((await (await call(consulting,undefined,secondCookie)).json()).initiatives,[]);
const initiativesExport = await (await call(privacy+'/export',undefined,liveCookie)).json();
assert.equal(initiativesExport.records.consultingInitiatives.length,2);
const exportedMeasurement = initiativesExport.records.consultingInitiatives.find(item=>item.id===initiative.id);
assert.equal(exportedMeasurement.measured,0);
assert.equal(exportedMeasurement.target,80);
assert.equal(exportedMeasurement.approver,'Comitê Aurora');
const historyRoute=consulting+'?initiative='+initiative.id;
const revisedTarget={...closeInitiative,revision:2,target:90};
assert.equal((await call(consulting,revisedTarget,liveCookie)).status,200);
const subsequent={...revisedTarget,revision:3,measured:75,measuredOn:'2027-04-01',evidence:'Amostra revisada em abril.'};
assert.equal((await call(consulting,subsequent,liveCookie)).status,200);
const history=(await (await call(historyRoute,undefined,liveCookie)).json()).measurements;
assert.deepEqual(history.map(({measured,target})=>[measured,target]),[[75,90],[0,80]]);
assert.deepEqual((await (await call(historyRoute+'&before=4',undefined,liveCookie)).json()).measurements,history.slice(1));
assert.deepEqual((await (await call(historyRoute,undefined,secondCookie)).json()).measurements,[]);
assert.equal((await call(historyRoute)).status,401);
assert.equal((await (await call(privacy+'/export',undefined,liveCookie)).json()).records.consultingMeasurements.length,2);
const reviewQueue=consulting+'?reviewQueue=1';
const initialAdaptive=(await (await call(hub,undefined,secondCookie)).json()).adaptive;
assert.equal(initialAdaptive.stage,'Priorizar');
const memberInitiative={...subsequent,id:crypto.randomUUID(),revision:0,discoveryCycleId:legacyId};
assert.equal((await call(consulting,memberInitiative,secondCookie)).status,200);
assert.equal((await (await call(hub,undefined,secondCookie)).json()).adaptive.stage,'Mensurar');
const submitReview={action:'submitReview',initiativeId:memberInitiative.id,revision:1,planVersion:mockPlan.version};
assert.equal((await call(consulting,submitReview,liveCookie)).status,404);
assert.equal((await call(consulting,submitReview,secondCookie)).status,200);
assert.equal((await call(consulting,submitReview,secondCookie)).status,200);
assert.equal((await call(consulting,{...submitReview,initiativeId:initiative.id,revision:4},liveCookie)).status,200);
assert.equal((await call(reviewQueue,undefined,secondCookie)).status,403);
const queue=(await (await call(reviewQueue,undefined,liveCookie)).json()).reviews;
assert.equal(queue.length,1);
const ownReview=sqlite.prepare('SELECT id FROM intelligence_consulting_review WHERE initiative_id=?').get(initiative.id);
assert.equal((await call(consulting,{action:'decideReview',reviewId:ownReview.id,decision:'approved',
  comment:'Revisão do próprio registro.',planVersion:mockPlan.version},liveCookie)).status,409);
assert.equal(queue[0].measured,75);
const decision={action:'decideReview',reviewId:queue[0].id,decision:'changes',
  comment:'Anexe o critério de amostragem ao registro.',planVersion:mockPlan.version};
assert.equal((await call(consulting,decision,secondCookie)).status,403);
assert.equal((await call(consulting,decision,liveCookie,'https://elsewhere.example.test')).status,403);
assert.equal((await call(consulting,decision,liveCookie)).status,200);
assert.equal((await call(consulting,{...decision,decision:'approved'},liveCookie)).status,409);
const memberHistory=(await (await call(consulting+'?initiative='+memberInitiative.id,undefined,secondCookie)).json()).measurements;
assert.equal(memberHistory[0].decision,'changes');
assert.equal((await (await call(hub,undefined,secondCookie)).json()).adaptive.stage,'Revisar evidências');
assert.equal(memberHistory[0].comment,decision.comment);
assert.equal((await (await call(privacy+'/export',undefined,secondCookie)).json()).records.consultingReviews.length,1);
const resubmitted={...memberInitiative,revision:1,evidence:'Critério de amostragem e casos conferidos.'};
assert.equal((await call(consulting,resubmitted,secondCookie)).status,200);
assert.equal((await call(consulting,{...submitReview,revision:2},secondCookie)).status,200);
const secondQueue=(await (await call(reviewQueue,undefined,liveCookie)).json()).reviews;
assert.equal(secondQueue.length,1);
assert.equal((await call(consulting,{...decision,reviewId:secondQueue[0].id,decision:'approved',
  comment:'Amostragem conferida e documentada.'},liveCookie)).status,200);
const reviewedHistory=(await (await call(consulting+'?initiative='+memberInitiative.id,undefined,secondCookie)).json()).measurements;
assert.deepEqual(reviewedHistory.map(({decision})=>decision),['approved','changes']);
const adaptiveAfter=(await (await call(hub,undefined,secondCookie)).json());
assert.equal(adaptiveAfter.adaptive.stage,'Reavaliar');
assert.equal(adaptiveAfter.discovery.total,await (await call(cyclesRoute,undefined,secondCookie)).json().then(data=>data.cycles[0].result.total));
assert.deepEqual((await (await call(reviewQueue,undefined,liveCookie)).json()).reviews,[]);
const evaluation={action:'assess',attemptId:crypto.randomUUID(),assessmentVersion:mentoringCatalog.assessmentVersion,answers:[1,0,0,0,0,1]};
assert.equal(mentoringCatalog.assessmentQuestions.length,6);
assert.ok(mentoringCatalog.assessmentQuestions.every(item=>!Object.hasOwn(item,'answer')));
assert.equal((await call(mentoring,{...evaluation,answers:[1]},liveCookie)).status,400);
assert.equal((await call(mentoring,evaluation,liveCookie,'https://external.example.test')).status,403);
const firstAssessment=(await (await call(mentoring,evaluation,liveCookie)).json()).assessments[0];
assert.deepEqual(firstAssessment.scores.map(item=>item.correct),[2,0,2]);
assert.deepEqual(firstAssessment.recommended,['review']);
assert.deepEqual((await (await call(mentoring,evaluation,liveCookie)).json()).assessments,[firstAssessment]);
const followUp={...evaluation,attemptId:crypto.randomUUID(),answers:[1,0,2,1,0,1]};
const assessments=(await (await call(mentoring,followUp,liveCookie)).json()).assessments;
assert.deepEqual(assessments.map(item=>item.scores.map(score=>score.correct)),[[2,2,2],[2,0,2]]);
assert.deepEqual((await (await call(mentoring,undefined,secondCookie)).json()).assessments,[]);
assert.deepEqual((await (await call(mentoring,undefined,liveCookie)).json()).plan,mentoringUpdated);
assert.equal((await (await call(privacy+'/export',undefined,liveCookie)).json()).records.mentoringAssessments.length,2);
assert.equal(mentoringCatalog.simulationScenarios.length,3);
assert.ok(mentoringCatalog.simulationScenarios.every(item=>item.options.every(option=>!Object.hasOwn(option,'feedback'))));
const simulation={action:'simulate',attemptId:crypto.randomUUID(),scenarioId:'chamado',
  optionId:'pausa',simulationVersion:mentoringCatalog.simulationVersion};
assert.equal((await call(mentoring,{...simulation,optionId:'invalid'},liveCookie)).status,400);
assert.equal((await call(mentoring,simulation,liveCookie,'https://external.example.test')).status,403);
const outcome=(await (await call(mentoring,simulation,liveCookie)).json()).simulation;
assert.match(outcome.feedback,/critérios|retomar/);
assert.deepEqual((await (await call(mentoring,simulation,liveCookie)).json()).simulation,outcome);
assert.equal((await call(mentoring,{...simulation,optionId:'fila'},liveCookie)).status,409);
assert.deepEqual((await (await call(mentoring,undefined,secondCookie)).json()).simulations,[]);
const followSimulation={...simulation,attemptId:crypto.randomUUID(),optionId:'fila'};
const newOutcome=(await (await call(mentoring,followSimulation,liveCookie)).json()).simulation;
const mentorState=(await (await call(mentoring,undefined,liveCookie)).json());
assert.deepEqual(mentorState.simulations,[newOutcome]);
assert.deepEqual(mentorState.plan,mentoringUpdated);
assert.equal((await (await call(privacy+'/export',undefined,liveCookie)).json()).records.mentoringSimulations.length,2);
const queueRoute=mentoring+'?mentoringQueue=1';
const mentorRequest={action:'requestMentor',id:crypto.randomUUID(),competencyId:'review',
  objective:'Praticar a revisão humana de um caso fictício.'};
assert.equal((await call(mentoring,mentorRequest,secondCookie,'https://external.example.test')).status,403);
assert.equal((await call(mentoring,{...mentorRequest,objective:'curto'},secondCookie)).status,400);
assert.equal((await call(mentoring,mentorRequest,secondCookie)).status,200);
assert.equal((await call(mentoring,mentorRequest,secondCookie)).status,200);
assert.equal((await call(mentoring,{...mentorRequest,id:crypto.randomUUID()},secondCookie)).status,409);
assert.deepEqual((await (await call(mentoring,undefined,liveCookie)).json()).requests,[]);
assert.equal((await call(queueRoute,undefined,secondCookie)).status,403);
const mentorQueue=(await (await call(queueRoute,undefined,liveCookie)).json()).queue;
assert.deepEqual(mentorQueue.map(item=>item.id),[mentorRequest.id]);
const scheduledAt=(Math.floor(Date.now()/1800000)+4)*1800;
const answerMentor={action:'respondMentor',id:mentorRequest.id,decision:'scheduled',scheduledAt,reply:'Sessão fictícia de revisão humana.'};
assert.equal((await call(mentoring,answerMentor,secondCookie)).status,403);
assert.equal((await call(mentoring,{...answerMentor,scheduledAt:scheduledAt+1},liveCookie)).status,400);
const calendarRoute=mentoring+'?calendar='+mentorRequest.id;
assert.equal((await call(calendarRoute,undefined,secondCookie)).status,404);
const bookedMentor=await call(mentoring,answerMentor,liveCookie);
assert.equal(bookedMentor.status,200);
assert.deepEqual((await bookedMentor.json()).agenda,[{competencyId:'review',scheduledAt}]);
assert.equal((await call(calendarRoute)).status,401);
assert.equal((await call(calendarRoute,undefined,liveCookie)).status,404);
const calendar=await call(calendarRoute,undefined,secondCookie);
assert.equal(calendar.status,200);
assert.match(calendar.headers.get('content-type'),/^text\/calendar/);
assert.equal(calendar.headers.get('cache-control'),'private, no-store');
const event=await calendar.text();
const calendarDate=seconds=>new Date(seconds*1000).toISOString().replace(/[-:]/g,'').replace('.000Z','Z');
assert.ok(event.includes('DTSTART:'+calendarDate(scheduledAt)+'\r\n'));
assert.ok(event.includes('DTEND:'+calendarDate(scheduledAt+1800)+'\r\n'));
assert.ok(!event.includes(mentorRequest.objective) && !event.includes(answerMentor.reply));
const followMentor={...mentorRequest,id:crypto.randomUUID()};
assert.equal((await call(mentoring,followMentor,secondCookie)).status,200);
assert.equal((await call(mentoring,{...answerMentor,id:followMentor.id},liveCookie)).status,409);
const ownerRequests=(await (await call(mentoring,undefined,secondCookie)).json()).requests;
assert.equal(ownerRequests.find(item=>item.id===mentorRequest.id).scheduledAt,scheduledAt);
const cancelMentor={action:'cancelMentor',id:mentorRequest.id};
assert.equal((await call(mentoring,cancelMentor,liveCookie)).status,409);
assert.equal((await call(mentoring,cancelMentor,secondCookie)).status,200);
assert.equal((await call(calendarRoute,undefined,secondCookie)).status,404);
assert.deepEqual((await (await call(queueRoute,undefined,liveCookie)).json()).agenda,[]);
assert.equal((await call(mentoring,{...answerMentor,id:followMentor.id},liveCookie)).status,200);
assert.equal((await (await call(privacy+'/export',undefined,secondCookie)).json()).records.mentoringRequests.length,2);
const labSaved={caseId:'arquitetura',optionId:'selecionar',scenarioVersion:labCatalog.version,remember:true};
assert.equal((await call(lab,{...labSaved,optionId:'invalid'},liveCookie)).status,400);
assert.equal((await call(lab,labSaved,liveCookie,'https://outside.example.test')).status,403);
assert.equal((await call(lab,labSaved,liveCookie)).status,200);
assert.equal((await call(lab,labSaved,liveCookie)).status,200);
const labHistory=(await (await call(lab,undefined,liveCookie)).json()).history;
assert.equal(labHistory.length,1);
assert.equal(labHistory[0].option.id,'selecionar');
assert.match(labHistory[0].option.evidence,/fontes aprovadas/);
assert.deepEqual((await (await call(lab,undefined,secondCookie)).json()).history,[]);
assert.equal((await (await call(privacy+'/export',undefined,liveCookie)).json()).records.labHistory.length,1);
const projection={action:'project',modelVersion:labCatalog.projectionModel.version,inventoried:2,reviewed:0};
assert.equal((await call(lab,{...projection,inventoried:11},liveCookie)).status,400);
assert.equal((await call(lab,{...projection,reviewed:1.5},liveCookie)).status,400);
assert.equal((await call(lab,{...projection,modelVersion:'old'},liveCookie)).status,409);
assert.equal((await call(lab,projection,liveCookie,'https://elsewhere.example.test')).status,403);
assert.equal((await (await call(lab,projection,liveCookie)).json()).estimate,32);
const atTarget=await (await call(lab,{...projection,inventoried:8,reviewed:6},liveCookie)).json();
assert.equal(atTarget.estimate,65);
assert.deepEqual([atTarget.inventoryEffect,atTarget.reviewEffect],[15,18]);
assert.equal(atTarget.gap,0);
const guide={...labSaved,action:'guide',withAi:false};
const editorial=await (await call(lab,guide,liveCookie)).json();
assert.equal(editorial.mode,'editorial');
assert.equal(editorial.routing.specialist.id,'privacy');
const regulation=await (await call('intelligence/explain',{...inputs,perspective:'Regulatória',intent:'risks'},liveCookie)).json();
assert.equal(regulation.routing.intent,'risks');
assert.equal(regulation.routing.specialist.id,'regulatory');
assert.equal((await call('intelligence/explain',{...inputs,intent:'write'},liveCookie)).status,400);
assert.equal(editorial.plan.phaseId,'inventariar');
assert.match(editorial.plan.evidence,/fontes aprovadas/);
assert.equal((await call(lab,{...guide,optionId:'wrong'},liveCookie)).status,400);
assert.equal((await (await call('intelligence/scenario',undefined,liveCookie)).json()).indicators[0].current,32);
const compareContext={...inputs,intent:'compare',track:'individual'};
assert.equal((await call('intelligence/explain',compareContext)).status,401);
assert.equal((await call('intelligence/explain',{...compareContext,track:'invalid'},liveCookie)).status,400);
const beforeCompare=(await (await call('intelligence/explain',compareContext,liveCookie)).json()).comparison;
assert.equal(beforeCompare.status,'insufficient');
const followUpCycle={...individualInput,id:crypto.randomUUID(),answers:Object.fromEntries(individualBank.questions.flatMap(group=>group.items.map(({id})=>[id,'4'])))};
assert.equal((await call(individualHistory,followUpCycle,liveCookie)).status,200);
env.INTELLIGENCE_OPENAI_KEY='fixture-not-a-real-key';
let calledComparisonProvider=false;
globalThis.fetch=async()=>{calledComparisonProvider=true; throw new Error('Ferramenta determinística.');};
const privateCompare=(await (await call('intelligence/explain',{...compareContext,accountId:secondAccountId},liveCookie)).json()).comparison;
assert.equal(privateCompare.status,'comparable');
assert.equal(privateCompare.latest.id,followUpCycle.id);
assert.equal(privateCompare.earlier.id,ownIndividual.id);
assert.equal(privateCompare.delta,25);
const otherCompare=(await (await call('intelligence/explain',compareContext,secondCookie)).json()).comparison;
assert.equal(otherCompare.status,'insufficient');
const legacyCompare=(await (await call('intelligence/explain',{...inputs,intent:'compare'},secondCookie)).json()).comparison;
assert.equal(legacyCompare.status,'incompatible');
const practiceResult=(await (await call('intelligence/explain',{...inputs,itemId:'revisao',intent:'training'},liveCookie)).json()).training;
assert.equal(practiceResult.lessonId,'revisao');
assert.match(practiceResult.href,/academy\/\?dimension=intelligence$/);
assert.equal(calledComparisonProvider,false);
globalThis.fetch=priorFetch;
delete env.INTELLIGENCE_OPENAI_KEY;
// Percurso integrado com uma conta sem histórico anterior.
const journeyEmail='jornada-aurora@example.test';
assert.equal((await call('register',{name:'Jornada Aurora',email:journeyEmail,password,privacy:true})).status,201);
assert.equal((await call('verify-email',{token:token(),password})).status,200);
const journeyCookie=cookie(await call('login',{email:journeyEmail,password}));
const journey = async (route,payload,credential=journeyCookie) => {
  const response=await call(route,payload,credential);
  assert.equal(response.status,200,route);
  return response.json();
};
const startJourney=await journey(hub);
assert.equal(startJourney.adaptive.stage,'Diagnosticar');
const journeyBank=await journey(cyclesRoute);
const diagnosis={id:crypto.randomUUID(),questionnaireVersion:journeyBank.questionnaireVersion,
  scoringVersion:journeyBank.scoringVersion,answers:focusedAnswers};
const initialScore=(await journey(cyclesRoute,diagnosis)).cycle.result.total;
const priorityJourney=(await journey(cyclesRoute)).recommendation;
assert.equal(priorityJourney.phaseId,'controlar');
const prioritizedJourney=(await journey(hub)).adaptive;
assert.equal(prioritizedJourney.stage,'Priorizar');
assert.match(prioritizedJourney.href,new RegExp(diagnosis.id));

const journeyPlan={...initiative,id:crypto.randomUUID(),phaseId:priorityJourney.phaseId,discoveryCycleId:diagnosis.id,status:'active'};
await journey(consulting,journeyPlan);
assert.equal((await journey(hub)).adaptive.stage,'Executar');
await journey(consulting,{...journeyPlan,revision:1,status:'complete',metric:'Casos críticos revisados (%)',target:90,
  measured:90,measuredOn:'2027-04-01',evidence:'Amostra fictícia conferida no piloto do Grupo Aurora.'});
assert.equal((await journey(hub)).adaptive.stage,'Mensurar');
assert.equal((await journey(hub)).discovery.total,initialScore);
await journey(consulting,{action:'submitReview',initiativeId:journeyPlan.id,revision:2,planVersion:mockPlan.version});
const pendingJourneyReview=(await journey(reviewQueue,undefined,liveCookie)).reviews.find(item=>item.title===journeyPlan.title);
assert.ok(pendingJourneyReview);
await journey(consulting,{action:'decideReview',reviewId:pendingJourneyReview.id,decision:'approved',
  comment:'A evidência fictícia demonstra o critério acordado.',planVersion:mockPlan.version},liveCookie);
const afterApproval=await journey(hub);
assert.equal(afterApproval.adaptive.stage,'Reavaliar');
assert.equal(afterApproval.discovery.total,initialScore);
const updatedJourney=await journey(cyclesRoute,{...diagnosis,id:crypto.randomUUID(),answers:makeAnswers('4')});
const finalJourney=await journey('intelligence/explain',{...inputs,intent:'compare'});
assert.equal(finalJourney.comparison.delta,updatedJourney.cycle.result.total-initialScore);
assert.ok(finalJourney.comparison.delta>0);
assert.equal((await call('logout',{},journeyCookie)).status,200);
assert.equal((await call(hub,undefined,journeyCookie)).status,401);
console.log('Jornada conjunta: acesso, diagnóstico, prioridade, iniciativa, evidência, revisão e comparação passaram.');
env.MODE='producao';
assert.equal((await call(lab,projection,liveCookie)).status,404);
assert.equal((await call(knowledge,question,secondCookie)).status,404);
assert.equal((await call(calendarRoute,undefined,secondCookie)).status,404);
assert.equal((await call(queueRoute,undefined,liveCookie)).status,404);
assert.equal((await call(mentoring,simulation,liveCookie)).status,404);
assert.equal((await call(mentoring,evaluation,liveCookie)).status,404);
assert.equal((await call(reviewQueue,undefined,liveCookie)).status,404);
assert.equal((await call(historyRoute,undefined,liveCookie)).status,404);
assert.equal((await call(consulting,initiative,liveCookie)).status,404);
assert.equal((await call(video,undefined,liveCookie)).status,404);
assert.equal((await call(progressRoute,undefined,liveCookie)).status,404);
assert.equal((await call(progressRoute,finish,liveCookie)).status,404);
assert.equal((await call(cyclesRoute,undefined,liveCookie)).status,404);
assert.equal((await call(knowledge,undefined,liveCookie)).status,404);
assert.equal((await call(academy,undefined,liveCookie)).status,404);
assert.equal((await call(academy,correct,liveCookie)).status,404);
assert.equal((await call(lab,undefined,liveCookie)).status,404);
assert.equal((await call(lab,labInput,liveCookie)).status,404);
assert.equal((await call(consulting,undefined,liveCookie)).status,404);
assert.equal((await call(consulting,draftInput,liveCookie)).status,404);
assert.equal((await call(mentoring,undefined,liveCookie)).status,404);
assert.equal((await call(mentoring,pdi,liveCookie)).status,404);
assert.equal((await call(hub,undefined,liveCookie)).status,404);
assert.equal((await call(privacy+'/export',undefined,liveCookie)).status,404);
assert.equal((await call(individualHistory,undefined,liveCookie)).status,404);
assert.equal((await call(cyclesRoute,cycle,liveCookie)).status,404);
assert.equal((await call(exportRoute,undefined,liveCookie)).status,404);
console.log('Ciclos versionados, cálculo, repetição, evidência insuficiente e isolamento passaram.');
console.log('Andamento, validação, conflitos, isolamento e pontuação preservada passaram.');

assert.equal((await gate({cookie:liveCookie})).status,404);
assert.equal((await call('intelligence/scenario',undefined,liveCookie)).status,404);
console.log('Homologação, autenticação, nove perspectivas, fonte, provedor simulado, fallback, minimização e bloqueio de produção passaram.');
