/* Captures the real application using isolated signed test identities and synthetic records. */
import{mkdir}from'node:fs/promises';const{chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');import{runtime}from'../tests/helpers/runtime.mjs';
const env=await runtime();let browser;try{
 const owner=env.client(),mediator=env.client();await owner('account/identity','POST',{idToken:await env.sign('demo-developer')});await mediator('account/identity','POST',{idToken:await env.sign('demo-mediator')});
 const password='gallery-synthetic-pass-123';let project=(await owner('developer/projects','POST',{name:'Northstar — Website launch',code:'DEMO-NORTHSTAR',password})).data;
 const leads=[['Northstar Studio','Design studio','northstar@example.invalid','In progress'],['Harbor & Co.','Consulting','harbor@example.invalid','New'],['Fieldwork Design','Architecture','fieldwork@example.invalid','Awaiting review'],['Pine & Paper','Publishing','pine@example.invalid','Completed'],['CedarWorks','Technology','cedar@example.invalid','New']];
 for(const[client,company,email,status]of leads)project=(await owner(`developer/projects/${project.id}/rows`,'POST',{schemaVersion:1,values:{client,company,email,status,date:'2026-12-14'}})).data;
 await mediator('account/join','POST',{code:project.code,password});const base='workspaces/'+project.id,control=(await owner(base+'/control')).data,person=control.people[0];
 await owner(base+'/control/'+person.id,'PUT',{enabled:true,columnIds:['client','status','date'],rowMode:'selected',rowIds:project.rows.slice(0,3).map(r=>r.id),expectedRevision:person.revision,schemaVersion:project.schemaVersion,rowsVersion:project.rowsVersion,view:{columnIds:['client','company','status','date'],rowMode:'all',rowIds:[]},review:{mode:'all',columnIds:[],pipeline:true}});
 await mediator(`mediator/projects/${project.id}/rows/${project.rows[0].id}`,'PATCH',{schemaVersion:1,rowVersion:0,values:{client:'Northstar Studio — Website',status:'Awaiting review',date:'2026-12-15'},reason:'The client confirmed the website brief. Please review the updated stage and follow-up date.',evidence:'https://example.invalid/project-brief'});
 const me=(await owner(base+'/people')).data.people.find(p=>p.role==='developer').id;
 for(const[i,row]of project.rows.entries())await owner(base+'/pipeline/'+row.id,'PUT',{version:0,stage:['Proposal sent','Contacted','Qualified','Won','New'][i],assignee:i<2?me:person.id,due:i===0?'2026-12-13':'2026-12-15',nextAction:['Review the proposal with the client','Send the discovery questions','Prepare the project estimate','Schedule the delivery handoff','Arrange an introductory call'][i],complete:i===3});
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});const context=await browser.newContext({viewport:{width:1440,height:960},deviceScaleFactor:1.5,reducedMotion:'reduce'});await context.addCookies([...owner.cookies].map(([name,value])=>({name,value,url:env.base,httpOnly:true,sameSite:'Lax'})));const page=await context.newPage();
 await mkdir('work/gallery/captures',{recursive:true});
 const views=[['clients','clients'],['control','control'],['reviews','reviews'],['followups','today'],['imports','import']];
 for(const theme of['day','dark']){
  await page.evaluate(theme=>localStorage.setItem('relay-theme',theme),theme).catch(()=>{});
  for(const[id,view]of views){
   await page.goto(env.base+'/developer?workspace='+project.id+'&view='+view);await page.locator('#main-content h1').waitFor();await page.getByRole('button',{name:theme==='day'?'Day':'Dark',exact:true}).click();
   if(view==='clients')await page.getByText('Northstar Studio',{exact:true}).waitFor();
   if(view==='control')await page.getByText('Visible client data',{exact:true}).waitFor();
   if(view==='reviews')await page.getByRole('button',{name:'Approve',exact:true}).waitFor();
   if(view==='today')await page.getByText('Review the proposal with the client',{exact:true}).waitFor();
   if(view==='import'){
    await page.locator('#lead-file').setInputFiles({name:'Example leads.csv',mimeType:'text/csv',buffer:Buffer.from('Client name,Email address\nSummit Collective,summit@example.invalid\nMaple Studio,maple@example.invalid\nNorthstar Studio,northstar@example.invalid\n')} );
    await page.getByRole('button',{name:'Validate preview',exact:true}).click();await page.locator('#validation-summary').getByText('1 duplicates',{exact:false}).waitFor();await page.locator('#import-preview').scrollIntoViewIfNeeded();
   }
   await page.waitForTimeout(300);
   if(view==='import')await page.locator('#import-preview').screenshot({path:'work/gallery/captures/'+id+'-'+theme+'.png'});
   else await page.screenshot({path:'work/gallery/captures/'+id+'-'+theme+'.png',clip:{x:232,y:0,width:1208,height:850}});
   console.log('Captured '+id+' ('+theme+').');
  }
 }
}finally{if(browser)await browser.close();await env.close();}
