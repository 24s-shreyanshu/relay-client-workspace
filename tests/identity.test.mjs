import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { identityConfig, verifyIdentity } from '../identity.mjs';
import { handleAccountApi } from '../accounts.mjs';
import { DatabaseSync } from 'node:sqlite';

test('Google identities require a trusted signature and phone sign-in cannot bypass Google-first access', async () => {
  const keys=await generateKeyPair('RS256');const jwk=await exportJWK(keys.publicKey);jwk.kid='test-key';
  const original=globalThis.fetch;
  const envNames=['FIREBASE_API_KEY','FIREBASE_AUTH_DOMAIN','FIREBASE_PROJECT_ID','FIREBASE_APP_ID','FIREBASE_PHONE_ENABLED'];const previous=Object.fromEntries(envNames.map(k=>[k,process.env[k]]));
  Object.assign(process.env,{FIREBASE_API_KEY:'public-test-key',FIREBASE_AUTH_DOMAIN:'relay-test.firebaseapp.com',FIREBASE_PROJECT_ID:'relay-test',FIREBASE_APP_ID:'test-app',FIREBASE_PHONE_ENABLED:'true'});
  let disabled=false;let revoked=false;let lookupSubject='test-user';
  globalThis.fetch=async input=>String(input).includes('service_accounts/v1/jwk')
    ? new Response(JSON.stringify({keys:[jwk]}),{headers:{'Content-Type':'application/json'}})
    : new Response(JSON.stringify({users:[{localId:lookupSubject,disabled,validSince:revoked?String(Math.floor(Date.now()/1000)+1):'0'}]}),{headers:{'Content-Type':'application/json'}});
  const now=Math.floor(Date.now()/1000);
  const token=(claims={},options={})=>new SignJWT({auth_time:now,email:'verified@example.invalid',email_verified:true,firebase:{sign_in_provider:'google.com'},...claims}).setProtectedHeader({alg:'RS256',kid:'test-key'}).setSubject(options.subject || 'test-user').setIssuer(options.issuer||'https://securetoken.google.com/relay-test').setAudience(options.audience||'relay-test').setIssuedAt(now).setExpirationTime(options.expires||now+3600).sign(keys.privateKey);
  try {
    assert.equal(identityConfig().enabled,true);
    assert.equal((await verifyIdentity(await token())).email,'verified@example.invalid');
    await assert.rejects(verifyIdentity(await token({firebase:{sign_in_provider:'phone'},phone_number:'+12025550123',email_verified:false})));
    for(const value of [
      await token({email_verified:false}),await token({auth_time:now-600}),await token({auth_time:now+100}),
      await token({firebase:{sign_in_provider:'password'}}),await token({}, {issuer:'https://attacker.invalid'}),
      await token({}, {audience:'another-project'}),await token({}, {expires:now-100}),
      await token({firebase:{sign_in_provider:'phone'},phone_number:'unverified'}),'fabricated',
    ]) await assert.rejects(verifyIdentity(value));
    const badKeys=await generateKeyPair('RS256');
    const bad=await new SignJWT({auth_time:now,firebase:{sign_in_provider:'google.com'},email:'x@example.invalid',email_verified:true}).setProtectedHeader({alg:'RS256',kid:'test-key'}).setIssuer('https://securetoken.google.com/relay-test').setAudience('relay-test').setSubject('test-user').setExpirationTime(now+3600).sign(badKeys.privateKey);
    await assert.rejects(verifyIdentity(bad));
    const db = new DatabaseSync(':memory:');
    db.exec(`CREATE TABLE developers (token TEXT PRIMARY KEY);
      CREATE TABLE developer_accounts (username TEXT PRIMARY KEY, owner TEXT UNIQUE, secret TEXT);
      CREATE TABLE account_identities (subject TEXT PRIMARY KEY, owner TEXT, provider TEXT, email TEXT, phone TEXT, display_name TEXT);
      CREATE TABLE google_sessions (token TEXT PRIMARY KEY, subject TEXT, verified_at BIGINT);`);
    db.prepare('INSERT INTO developers VALUES (?)').run('existing-owner');
    db.prepare('INSERT INTO developer_accounts VALUES (?, ?, ?)').run('existing-user','existing-owner','legacy-secret');
    const queries={get:(sql,...args)=>db.prepare(sql).get(...args),all:(sql,...args)=>db.prepare(sql).all(...args),run:(sql,...args)=>db.prepare(sql).run(...args)};
    let signedInOwner;
    const helpers={fail:(status,message)=>{throw Object.assign(new Error(message),{status})},result:(data,status=200)=>({data,status}),developer:async requestDb=> 'existing-owner',googleAccount:async()=> 'existing-owner',readCookie:()=>null,passwordHash:()=> 'hashed',startDeveloperSession:async(d,r,s,owner)=>{signedInOwner=owner;return crypto.randomUUID()},loginLimit:async()=>({address:'test',now:Date.now(),attempts:0}),recordAttempt:async()=>{}};
    const invoke=(value,mode,auth=helpers)=>handleAccountApi(queries,{method:'POST'},{},'/api/account/identity',{idToken:value,mode},auth);
    assert.equal((await invoke(await token(),'link')).status,200);
    assert.equal(signedInOwner,'existing-owner');
    const savedAccount = await handleAccountApi(queries,{method:'GET'},{},'/api/account/session',null,helpers);
    assert.equal(savedAccount.data.identities.length,1);
    assert.equal(savedAccount.data.identities[0].provider,'google.com');
    assert.equal(savedAccount.data.identities[0].email,'verified@example.invalid');
    assert.equal((await invoke(await token(),'login')).status,200);
    assert.equal(signedInOwner,'existing-owner');
    assert.equal((await invoke(await token(),'link',{...helpers,developer:async()=> 'another-owner'})).status,409);
    // An identical email on another verified UID must not automatically merge accounts.
    lookupSubject='second-user';
    assert.equal((await invoke(await token({}, {subject:'second-user'}),'login')).status,200);
    assert.notEqual(signedInOwner,'existing-owner');
    assert.equal(db.prepare('SELECT COUNT(*) AS total FROM developer_accounts').get().total,2);
    lookupSubject='test-user';db.close();
    disabled=true;await assert.rejects(verifyIdentity(await token()));disabled=false;
    revoked=true;await assert.rejects(verifyIdentity(await token()));
  } finally {
    globalThis.fetch=original;
    for(const key of envNames){if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key]}
  }
});
