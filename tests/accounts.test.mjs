import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';

function client(base) {
  const cookies = new Map();
  return async (path, method = 'GET', body) => {
    const response = await fetch(base + '/api/' + path, { method, headers: { Cookie: [...cookies].map(([k,v]) => k+'='+v).join('; '), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');const at = pair.indexOf('=');
      cookies.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return { status: response.status, data: await response.json() };
  };
}

test('account workspace history, isolation, mediator permissions, migration and revocation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'relay-account-test-'));
  const socket = createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
  const server = spawn(process.execPath, ['server.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: String(port), RELAY_DATA_DIR: dir, DATABASE_URL: '', POSTGRES_URL: '', BLOB_READ_WRITE_TOKEN: '', BLOB_STORE_ID: '', VERCEL: '', FIREBASE_API_KEY: '', FIREBASE_PROJECT_ID: '', FIREBASE_AUTH_DOMAIN: '', FIREBASE_APP_ID: '' }, stdio: ['ignore','pipe','pipe'] });
  try {
    await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{if(d.toString().includes('ScopeGivi is ready'))resolve()});server.once('error',reject);server.once('exit',()=>reject(new Error('Server exited')))});
    const base='http://127.0.0.1:'+port;
    const alice=client(base), bob=client(base), eve=client(base), guest=client(base);
    const password='test-password-'+crypto.randomUUID();
    assert.equal((await guest('account/config')).data.enabled,false);
    assert.equal((await guest('account/workspaces')).status,401);
    assert.equal((await alice('developer/register','POST',{username:'alice',password})).status,201);
    assert.equal((await bob('account/register','POST',{username:'bob',password})).status,201);
    const first=(await alice('developer/projects','POST',{name:'Website build',code:'SITE-001',password})).data;
    const second=(await alice('developer/projects','POST',{name:'Mobile app',code:'APP-002',password})).data;
    const privateProject=(await bob('developer/projects','POST',{name:'Private project',code:'PRIVATE-003',password})).data;
    assert.equal((await bob('account/projects/'+first.id)).status,404);
    assert.equal((await bob('account/join','POST',{code:first.code,password:'incorrect'})).status,401);
    assert.equal((await bob('account/join','POST',{code:first.code,password})).status,200);
    assert.equal((await bob('account/join','POST',{code:second.code,password})).status,200);
    await bob('account/join','POST',{code:first.code,password});
    let cards=(await bob('account/workspaces')).data.workspaces;
    assert.equal(cards.length,3);assert.equal(cards.filter(p=>p.role==='mediator').length,2);
    assert.equal(cards.find(p=>p.id===privateProject.id).role,'developer');
    assert.equal('rows' in cards[0],false);
    assert.equal((await bob('mediator/session?projectId='+second.id)).data.id,second.id);
    assert.equal((await guest('mediator/session?projectId='+second.id)).status,401);
    assert.equal((await bob('developer/projects/'+first.id+'/layout','PUT',{schemaVersion:1,rowsVersion:0,columns:first.columns,rowCount:1})).status,404);
    assert.equal((await bob('mediator/projects/'+first.id+'/layout','PUT',{schemaVersion:1,rowsVersion:0,columns:first.columns,rowCount:1})).status,403);
    const populated=(await alice('developer/projects/'+first.id+'/rows','POST',{schemaVersion:1,values:{client:'Sample client'}})).data;
    assert.equal((await bob('mediator/projects/'+first.id+'/rows/'+populated.rows[0].id,'PATCH',{schemaVersion:1,rowVersion:0,values:{client:'Updated client'}})).status,200);
    await bob('account/sign-out','POST',{});
    assert.equal((await bob('account/workspaces')).status,401);
    const bobAgain=client(base);
    assert.equal((await bobAgain('account/session','POST',{username:'bob',password})).status,200);
    assert.equal((await bobAgain('account/workspaces')).data.workspaces.length,3);
    // An existing project login is saved only after that browser authenticates a personal account.
    assert.equal((await eve('mediator/session','POST',{code:first.code,password})).status,200);
    assert.equal((await eve('account/register','POST',{username:'eve',password})).status,201);
    assert.equal((await eve('account/workspaces')).data.workspaces[0].id,first.id);
    assert.equal((await eve('account/projects/'+privateProject.id)).status,404);
    assert.equal((await eve('mediator/projects/'+privateProject.id+'/rows/'+populated.rows[0].id,'PATCH',{schemaVersion:1,rowVersion:0,values:{}})).status,404);
    await eve('account/sign-out','POST',{});
    assert.equal((await eve('mediator/session')).status,401);
    // Password rotation revokes saved member access as well as legacy mediator sessions.
    assert.equal((await alice('developer/projects/'+first.id+'/password','PUT',{password:password+'-new'})).status,200);
    cards=(await bobAgain('account/workspaces')).data.workspaces;
    assert.equal(cards.some(p=>p.id===first.id),false);assert.equal(cards.some(p=>p.id===second.id),true);
    assert.equal((await bobAgain('account/projects/'+first.id)).status,404);
    assert.equal((await bobAgain('mediator/projects/'+first.id+'/rows/'+populated.rows[0].id,'PATCH',{schemaVersion:1,rowVersion:1,values:{}})).status,404);
    assert.equal((await bobAgain('account/join','POST',{code:first.code,password})).status,401);
    assert.equal((await bobAgain('account/join','POST',{code:first.code,password:password+'-new'})).status,200);
    assert.equal((await guest('account/identity','POST',{idToken:'fabricated'})).status,503);
    assert.equal((await alice('developer/workspace')).data.projects.length,2);
  } finally {
    const exited=once(server,'exit');server.kill();await exited;await rm(dir,{recursive:true,force:true});
  }
});
