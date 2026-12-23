import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {fileFields} from '../public/import-fields.js';
import {runtime} from './helpers/runtime.mjs';

test('File headers preserve names and order, infer compatible types, and reject ambiguous columns',()=>{
 const headers=['Business name','Email address','Phone number','Status','Follow-up date','₹ Budget'];
 const rows=[{values:['Northstar','hello@example.invalid','0012345678','New','2026-12-15','2500']}];
 assert.deepEqual(fileFields(headers,rows).map(({name,type})=>({name,type})),headers.map((name,i)=>({name,type:['text','email','phone','status','date','text'][i]})));
 assert.equal(fileFields(['Status'],[{values:['Contacted']}])[0].type,'status');
 assert.equal(fileFields(['Status'],[{values:['Waiting on legal']}])[0].type,'text');
 assert.equal(fileFields(['Email'],[{values:['Not supplied']}])[0].type,'text');
 assert.equal(fileFields(['Date'],[{values:['2026-02-31']}])[0].type,'text');
 assert.throws(()=>fileFields(['Name','name'],[]),/unique name/);
 assert.throws(()=>fileFields(['Name',''],[]),/field name/);
 assert.throws(()=>fileFields(['Name'],[{values:['one','two']}]),/missing column/);
 assert.throws(()=>fileFields(Array.from({length:21},(_,i)=>'Field '+i),[]),/20 named columns/);
});

test('Automatic file tables save exact fields atomically, protect existing rows, and enforce private owner access',async()=>{
 const env=await runtime();try{
  const owner=env.client(),mediator=env.client(),guest=env.client();
  for(const[name,client]of [['table-owner',owner],['table-mediator',mediator]])await client('account/identity','POST',{idToken:await env.sign(name)});
  const p=(await owner('developer/projects','POST',{name:'CSV table',code:'FILE-TABLE',password:'file-table-test-pass'})).data;
  await mediator('account/join','POST',{code:p.code,password:'file-table-test-pass'});
  const headers=['Business name','Email address','Phone number','Status','Follow-up date'],rows=[{values:['Northstar, Studio','northstar@example.invalid','0012345678','New','2026-12-15'],sourceRow:2}];
  const bytes=Buffer.from(headers.join(',')+'\n"Northstar, Studio",northstar@example.invalid,0012345678,New,2026-12-15\n');
  const input={tableMode:'file',schemaVersion:1,rowsVersion:0,filename:'leads.csv',digest:createHash('sha256').update(bytes).digest('hex'),duplicateMode:'skip',mapping:fileFields(headers,rows),rows};
  const root='workspaces/'+p.id+'/imports/';
  assert.equal((await guest(root+'preview','POST',input)).status,401);
  assert.equal((await mediator(root+'preview','POST',input)).status,403);
  assert.equal((await owner(root+'preview','POST',{...input,mapping:[null]})).status,400);
  assert.equal((await owner(root+'preview','POST',{...input,mapping:[input.mapping[0],{...input.mapping[1],name:'Business name'}]})).status,400);
  const preview=(await owner(root+'preview','POST',input));assert.equal(preview.status,200);assert.equal(preview.data.newColumns,5);assert.equal(preview.data.add,1);
  assert.equal((await owner('account/projects/'+p.id)).data.project.rows.length,0);
  const commit={...input,previewHash:preview.data.previewHash,batchId:randomUUID(),source:{filename:'leads.csv',mime:'text/csv',base64:bytes.toString('base64')}};
  assert.equal((await owner(root+'commit','POST',{...commit,tableMode:'append'})).status,409);
  assert.equal((await mediator(root+'commit','POST',commit)).status,403);
  const saved=await owner(root+'commit','POST',commit);assert.equal(saved.status,200,JSON.stringify(saved.data));assert.equal(saved.data.added,1);
  assert.equal((await owner(root+'commit','POST',commit)).data.idempotent,true);
  const table=(await owner('account/projects/'+p.id)).data.project;
  assert.deepEqual(table.columns.map(c=>c.name),headers);assert.equal(table.columns.length,p.columns.length);assert.equal(table.schemaVersion,2);
  assert.deepEqual(table.columns.map(c=>table.rows[0].values[c.id]),rows[0].values);assert.equal(table.rows[0].source.row,2);
  assert.equal((await owner(root+'preview','POST',{...input,schemaVersion:2,rowsVersion:table.rowsVersion})).status,409);
  assert.deepEqual((await owner('account/projects/'+p.id)).data.project,table);
  const stale=(await owner('developer/projects','POST',{name:'Changed table',code:'STALE-FILE',password:'file-table-test-pass'})).data,staleRoot='workspaces/'+stale.id+'/imports/';
  const snapshot=(await owner(staleRoot+'preview','POST',input)).data;
  await owner('developer/projects/'+stale.id+'/rows','POST',{schemaVersion:1,values:{client:'Keep me'}});
  assert.equal((await owner(staleRoot+'commit','POST',{...commit,batchId:randomUUID(),previewHash:snapshot.previewHash})).status,409);
  assert.equal((await owner('account/projects/'+stale.id)).data.project.rows[0].values.client,'Keep me');
 }finally{await env.close();}
});
