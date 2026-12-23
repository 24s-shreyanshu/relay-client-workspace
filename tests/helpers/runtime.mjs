import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
export async function runtime(){
 const dir=await mkdtemp(join(tmpdir(),'scopegivi-features-')),keys=await generateKeyPair('RS256'),jwk=await exportJWK(keys.publicKey);jwk.kid='isolated-test-key';
 const sign=subject=>new SignJWT({auth_time:Math.floor(Date.now()/1000),email:subject+'@example.invalid',email_verified:true,name:subject,firebase:{sign_in_provider:'google.com'}}).setSubject(subject).setIssuer('https://securetoken.google.com/scopegivi-test').setAudience('scopegivi-test').setIssuedAt().setExpirationTime('1h').setProtectedHeader({alg:'RS256',kid:jwk.kid}).sign(keys.privateKey);
 const socket=createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 const server=spawn(process.execPath,['--import','./tests/helpers/provider.mjs','server.mjs'],{cwd:new URL('../..',import.meta.url),env:{...process.env,PORT:String(port),RELAY_DATA_DIR:dir,DATABASE_URL:'',POSTGRES_URL:'',BLOB_READ_WRITE_TOKEN:'',BLOB_STORE_ID:'',VERCEL:'',FIREBASE_API_KEY:'isolated-public-key',FIREBASE_AUTH_DOMAIN:'scopegivi-test.firebaseapp.com',FIREBASE_PROJECT_ID:'scopegivi-test',FIREBASE_APP_ID:'isolated-app',IDENTITY_TEST_PUBLIC_JWK:JSON.stringify(jwk)},stdio:['ignore','pipe','pipe']});
 let logs='';server.stderr.on('data',d=>logs+=d.toString());
 await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{if(d.toString().includes('WorkManaGVi is ready'))resolve()});server.once('error',reject);server.once('exit',()=>reject(new Error('Server exited: '+logs)))});
 const base='http://127.0.0.1:'+port;
 const client=()=>{const cookies=new Map();const request=async(path,method='GET',body)=>{const r=await fetch(base+'/api/'+path,{method,headers:{Cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),...(body&&{'Content-Type':'application/json'})},...(body&&{body:JSON.stringify(body)})});for(const cookie of r.headers.getSetCookie()){const pair=cookie.split(';')[0],i=pair.indexOf('=');cookies.set(pair.slice(0,i),pair.slice(i+1));}return{status:r.status,data:await r.json()};};request.cookies=cookies;return request;};
 return {base,dir,sign,client,logs:()=>logs,close:async()=>{server.kill();await once(server,'exit');await rm(dir,{recursive:true,force:true}).catch(()=>{});}};
}
