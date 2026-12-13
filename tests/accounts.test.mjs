import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync } from 'node:crypto';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';

function client(base) {
  const cookies = new Map();
  return async (path, method = 'GET', body) => {
    const response = await fetch(base + '/api/' + path, { method, headers: { Cookie: [...cookies].map(([k,v]) => k+'='+v).join('; '), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
    for (const cookie of response.headers.getSetCookie()) { const [pair]=cookie.split(';');const at=pair.indexOf('=');cookies.set(pair.slice(0,at),pair.slice(at+1)); }
    return { status: response.status, data: await response.json() };
  };
}

test('Google is required before role access; ownership, saved memberships and legacy recovery stay isolated', async () => {
 const dir=await mkdtemp(join(tmpdir(),'scopegivi-test-'));
 const keys=await generateKeyPair('RS256');const jwk=await exportJWK(keys.publicKey);jwk.kid='isolated-test-key';
 const sign=subject=>new SignJWT({auth_time:Math.floor(Date.now()/1000),email:subject+'@example.invalid',email_verified:true,name:subject,firebase:{sign_in_provider:'google.com'}}).setSubject(subject).setIssuer('https://securetoken.google.com/scopegivi-test').setAudience('scopegivi-test').setIssuedAt().setExpirationTime('1h').setProtectedHeader({alg:'RS256',kid:jwk.kid}).sign(keys.privateKey);
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 const server=spawn(process.execPath,['--import','./tests/helpers/provider.mjs','server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),RELAY_DATA_DIR:dir,DATABASE_URL:'',POSTGRES_URL:'',BLOB_READ_WRITE_TOKEN:'',BLOB_STORE_ID:'',VERCEL:'',FIREBASE_API_KEY:'isolated-public-key',FIREBASE_AUTH_DOMAIN:'scopegivi-test.firebaseapp.com',FIREBASE_PROJECT_ID:'scopegivi-test',FIREBASE_APP_ID:'isolated-app',IDENTITY_TEST_PUBLIC_JWK:JSON.stringify(jwk)},stdio:['ignore','pipe','pipe']});
 try {
  await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{if(d.toString().includes('ScopeGivi is ready'))resolve()});server.once('error',reject);server.once('exit',()=>reject(new Error('Server exited')))});
  const base='http://127.0.0.1:'+port;const alice=client(base),bob=client(base),guest=client(base),legacy=client(base);
  assert.equal((await guest('account/config')).data.providers.phone,false);
  assert.equal((await guest('account/workspaces')).status,401);
  assert.equal((await guest('account/recover','POST',{username:'old-account',password:'unknown'})).status,401);
  assert.equal((await guest('mediator/session','POST',{code:'OLD-001',password:'password'})).status,401);
  // Seed the previous account format, including real password hashing and unchanged client records.
  const password='legacy-'+randomBytes(18).toString('hex');const salt=randomBytes(16).toString('hex');const secret=salt+':'+scryptSync(password,salt,64).toString('hex');
  const db=new DatabaseSync(join(dir,'relay.sqlite'));db.exec('PRAGMA busy_timeout = 5000');
  db.prepare('INSERT INTO developers VALUES (?)').run('old-owner');db.prepare('INSERT INTO developer_accounts VALUES (?, ?, ?)').run('old-account','old-owner',secret);
  const oldData={name:'Preserved leads',columns:[{id:'client',name:'Business',type:'text'},{id:'status',name:'Status',type:'status'}],rows:[{id:'old-client',values:{client:'Example business',status:'New'}}],schemaVersion:1};
  db.prepare('INSERT INTO projects (id, owner, code, secret, data, created_at) VALUES (?, ?, ?, ?, ?, ?)').run('11111111-1111-1111-1111-111111111111','old-owner','OLD-001',secret,JSON.stringify(oldData),Date.now());
  assert.equal((await legacy('developer/session','POST',{username:'old-account',password})).status,200);
  assert.equal((await legacy('account/session')).data.googleAuthenticated,false);
  assert.equal((await legacy('developer/workspace')).data.code,'google_signin_required');
  assert.equal((await legacy('developer/projects','POST',{name:'Blocked',code:'BLOCKED',password})).status,401);
  assert.equal((await alice('account/identity','POST',{idToken:await sign('alice'),mode:'login'})).status,200);
  assert.equal((await alice('account/session')).data.googleAuthenticated,true);
  const first=(await alice('developer/projects','POST',{name:'Website build',code:'SITE-001',password})).data;
  const second=(await alice('developer/projects','POST',{name:'App build',code:'APP-002',password})).data;
  assert.equal((await bob('account/identity','POST',{idToken:await sign('bob'),mode:'login'})).status,200);
  const own=(await bob('developer/projects','POST',{name:'Private project',code:'PRIVATE-003',password})).data;
  assert.equal((await bob('account/projects/'+first.id)).status,404);
  assert.equal((await bob('account/join','POST',{code:first.code,password:'wrong'})).status,401);
  await bob('account/join','POST',{code:first.code,password});await bob('account/join','POST',{code:second.code,password});await bob('account/join','POST',{code:first.code,password});
  let cards=(await bob('account/workspaces')).data.workspaces;assert.equal(cards.length,3);assert.equal(cards.filter(p=>p.role==='mediator').length,2);assert.equal(cards.find(p=>p.id===own.id).role,'developer');assert.equal('rows' in cards[0],false);
  assert.equal((await bob('mediator/session?projectId='+second.id)).data.id,second.id);
  assert.equal((await guest('mediator/session?projectId='+second.id)).status,401);
  assert.equal((await bob('developer/projects/'+first.id+'/layout','PUT',{schemaVersion:1,rowsVersion:0,columns:first.columns,rowCount:1})).status,404);
  assert.equal((await bob('mediator/projects/'+first.id+'/layout','PUT',{schemaVersion:1,rowsVersion:0,columns:first.columns,rowCount:1})).status,403);
  const populated=(await alice('developer/projects/'+first.id+'/rows','POST',{schemaVersion:1,values:{client:'Sample client',status:'New'}})).data;
  assert.equal((await bob('mediator/projects/'+first.id+'/rows/'+populated.rows[0].id,'PATCH',{schemaVersion:1,rowVersion:0,values:{client:'Sample client',status:'Completed'}})).status,200);
  assert.equal((await alice('account/recover','POST',{username:'old-account',password:'wrong'})).status,401);
  assert.equal((await alice('account/recover','POST',{username:'old-account',password})).data.recovered,1);
  const recovered=(await alice('account/projects/11111111-1111-1111-1111-111111111111')).data.project;
  assert.deepEqual(recovered.rows,oldData.rows);assert.deepEqual(recovered.columns,oldData.columns);
  assert.equal((await alice('account/recover','POST',{username:'old-account',password})).data.recovered,0);
  assert.equal((await bob('account/recover','POST',{username:'old-account',password})).status,409);
  assert.equal((await bob('account/projects/11111111-1111-1111-1111-111111111111')).status,404);
  // Google sessions renew independently of the prior password sessions.
  db.prepare('UPDATE developer_sessions SET expires = ? WHERE owner = (SELECT owner FROM account_identities WHERE subject = ?)').run(Date.now()+10*86400000,'scopegivi-test:bob');
  assert.equal((await bob('account/workspaces')).data.workspaces.length,3);
  assert.equal((await bob('account/session')).data.googleAuthenticated,true);
  assert.equal((await alice('developer/projects/'+first.id+'/password','PUT',{password:password+'-new'})).status,200);
  cards=(await bob('account/workspaces')).data.workspaces;assert.equal(cards.some(p=>p.id===first.id),false);assert.equal(cards.some(p=>p.id===second.id),true);
  assert.equal((await bob('mediator/projects/'+first.id+'/rows/'+populated.rows[0].id,'PATCH',{schemaVersion:1,rowVersion:1,values:{}})).status,404);
  await bob('account/sign-out','POST',{});assert.equal((await bob('account/workspaces')).status,401);
  const bobAgain=client(base);await bobAgain('account/identity','POST',{idToken:await sign('bob'),mode:'login'});assert.equal((await bobAgain('account/workspaces')).data.workspaces.length,2);
  assert.equal((await guest('account/identity','POST',{idToken:'fabricated',mode:'login'})).status,401);
  assert.equal((await alice('developer/workspace')).data.projects.length,3);
  // Card actions enforce ownership and preserve shared data when a mediator leaves.
  assert.equal((await guest('account/projects/'+second.id,'DELETE',{confirmationCode:second.code})).status,401);
  assert.equal((await legacy('account/projects/'+second.id,'PATCH',{name:'Blocked',expectedName:second.name})).status,401);
  assert.equal((await bobAgain('account/projects/'+second.id,'PATCH',{name:'Unauthorized',expectedName:second.name})).status,403);
  assert.equal((await bobAgain('account/projects/'+second.id,'DELETE',{confirmationCode:second.code})).status,403);
  assert.equal((await bobAgain('account/projects/'+own.id+'/membership','DELETE',{})).status,403);
  const charlie=client(base);await charlie('account/identity','POST',{idToken:await sign('charlie'),mode:'login'});
  await charlie('account/join','POST',{code:second.code,password});
  const originalSecond=(await alice('account/projects/'+second.id)).data.project;
  assert.equal((await bobAgain('account/projects/'+second.id+'/membership','DELETE',{})).status,200);
  assert.equal((await bobAgain('account/projects/'+second.id)).status,404);
  assert.deepEqual((await alice('account/projects/'+second.id)).data.project,originalSecond);
  assert.equal((await charlie('account/projects/'+second.id)).status,200);
  assert.equal((await bobAgain('account/workspaces')).data.workspaces.length,1);
  const bobReturn=client(base);await bobReturn('account/identity','POST',{idToken:await sign('bob'),mode:'login'});
  assert.equal((await bobReturn('account/workspaces')).data.workspaces.length,1);
  assert.equal((await bobReturn('account/join','POST',{code:second.code,password})).status,200);
  assert.equal((await alice('account/projects/'+second.id,'PATCH',{name:' ',expectedName:second.name})).status,400);
  assert.equal((await alice('account/projects/'+second.id,'PATCH',{name:'x'.repeat(81),expectedName:second.name})).status,400);
  assert.equal((await alice('account/projects/'+second.id,'PATCH',{name:'Renamed build',expectedName:second.name})).status,200);
  assert.equal((await alice('account/projects/'+second.id,'PATCH',{name:'Stale name',expectedName:second.name})).status,409);
  const renamed=(await charlie('account/projects/'+second.id)).data.project;
  assert.equal(renamed.name,'Renamed build');assert.deepEqual({...renamed,name:second.name},originalSecond);
  assert.equal((await alice('account/projects/'+second.id,'DELETE',{confirmationCode:'wrong'})).status,400);
  assert.equal((await charlie('account/projects/'+second.id)).status,200);
  db.prepare('INSERT INTO mediator_sessions VALUES (?, ?, ?)').run('legacy-project-session',second.id,Date.now()+10000);
  assert.equal((await alice('account/projects/'+second.id,'DELETE',{confirmationCode:second.code})).status,200);
  assert.equal((await charlie('account/projects/'+second.id)).status,404);
  assert.equal((await bobReturn('mediator/session?projectId='+second.id)).status,404);
  assert.equal((await bobReturn('account/join','POST',{code:second.code,password})).status,401);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM project_members WHERE project_id = ?').get(second.id).count,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM mediator_sessions WHERE project_id = ?').get(second.id).count,0);
  assert.equal((await alice('developer/workspace')).data.projects.length,2);
  assert.deepEqual((await alice('account/projects/11111111-1111-1111-1111-111111111111')).data.project.rows,oldData.rows);
  db.close();
 } finally { const exited=once(server,'exit');server.kill();await exited;await rm(dir,{recursive:true,force:true}); }
});
