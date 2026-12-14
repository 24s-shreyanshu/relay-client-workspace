const chapters=[
 {name:'Import',title:'Bring work together.',description:'Preview your file, map its fields, and check for duplicates before importing.'},
 {name:'Control',title:'Share with control.',description:'Choose which rows and fields each mediator can view or change.'},
 {name:'Review',title:'Make every change count.',description:'Review suggested edits before they become client data.'},
 {name:'Follow up',title:'Keep the next step clear.',description:'Assign the next action and track each lead through the pipeline.'},
];
export function workflowShowcase(){
 return `<section class="workflow-showcase showcase-buffering" aria-label="Animated WorkManaGVi product tour">
  <div class="showcase-eyebrow"><span><i aria-hidden="true"></i> WORK, IN MOTION</span><span>12-SECOND TOUR</span></div>
  <div class="showcase-screen"><video class="showcase-video" src="/workmanagvi-workflow.mp4" poster="/workmanagvi-workflow-poster.webp" width="1000" height="820" preload="metadata" muted playsinline loop aria-label="Example project workflow: import sample leads, set mediator permissions, approve a status change and assign a follow-up." aria-describedby="showcase-description"></video></div>
  <div class="showcase-transport"><div class="showcase-chapters" role="group" aria-label="Choose a product tour chapter">${chapters.map((c,i)=>`<button type="button" data-showcase-chapter="${i}" aria-pressed="${i===0}"><span>0${i+1}</span>${c.name}<i aria-hidden="true"></i></button>`).join('')}</div><button type="button" class="showcase-toggle" aria-pressed="false" aria-label="Play product tour"><svg class="showcase-pause-icon" aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path d="M5 4h3v12H5zm7 0h3v12h-3z"/></svg><svg class="showcase-play-icon" aria-hidden="true" width="14" height="14" viewBox="0 0 20 20" fill="currentColor"><path d="m6 3 11 7-11 7z"/></svg></button></div>
  <div class="showcase-caption"><div><h2 id="showcase-title">${chapters[0].title}</h2><p id="showcase-description">${chapters[0].description}</p></div><span>EXAMPLE DATA</span></div>
  <p class="showcase-error" role="status" hidden>The video could not load. This still image shows an example workflow.</p>
 </section>`;
}
export function mountWorkflowShowcase(root){
 if(!root)return;const video=root.querySelector('video'),toggle=root.querySelector('.showcase-toggle'),buttons=[...root.querySelectorAll('[data-showcase-chapter]')],motion=matchMedia('(prefers-reduced-motion: reduce)'),events=new AbortController();
 let inView=false,userPaused=false,optedIn=false,dead=false,failed=false,current=0;
 const on=(target,name,fn)=>target.addEventListener(name,fn,{signal:events.signal});
 function paint(){const stage=Math.min(3,Math.floor((video.currentTime||0)/3));if(stage!==current){current=stage;root.querySelector('#showcase-title').textContent=chapters[stage].title;root.querySelector('#showcase-description').textContent=chapters[stage].description;}
  buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===stage));b.style.setProperty('--chapter-progress',i===stage?String(((video.currentTime||0)%3)/3):'0');});const playing=!video.paused;root.classList.toggle('showcase-playing',playing);toggle.setAttribute('aria-pressed',String(playing));toggle.setAttribute('aria-label',playing?'Pause product tour':'Play product tour');}
 function allowed(){return !dead&&!failed&&!userPaused&&inView&&!document.hidden&&(!motion.matches||optedIn)&&!document.querySelector('.logo-intro[open]');}
 function sync(){if(!root.isConnected)return destroy();if(allowed()){video.play().catch(error=>{if(error.name==='AbortError')return;userPaused=true;paint();});}else video.pause();paint();}
 function destroy(){if(dead)return;dead=true;video.pause();intersection.disconnect();bodyChanges.disconnect();events.abort();}
 const intersection=new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;sync();},{threshold:.2});intersection.observe(root);
 // Begin the tour after the startup film closes, and pause whenever the film is replayed.
 const bodyChanges=new MutationObserver(()=>{if(!root.isConnected)return destroy();if(document.querySelector('.logo-intro[open]')&&!video.paused){video.pause();video.currentTime=0;}sync();});bodyChanges.observe(document.body,{childList:true});
 on(toggle,'click',()=>{optedIn=true;userPaused=!video.paused;if(video.paused)inView=true;sync();});
 buttons.forEach((button,i)=>on(button,'click',()=>{video.currentTime=i*3+1.6;paint();if(!motion.matches){optedIn=true;userPaused=false;sync();}else{userPaused=true;video.pause();paint();}}));
 on(video,'timeupdate',paint);on(video,'play',paint);on(video,'pause',paint);on(video,'loadedmetadata',sync);on(video,'seeking',()=>root.classList.add('showcase-buffering'));on(video,'seeked',()=>root.classList.remove('showcase-buffering'));on(video,'loadeddata',()=>root.classList.remove('showcase-buffering'));
 on(video,'error',()=>{failed=true;root.classList.add('showcase-buffering');toggle.disabled=true;buttons.forEach(b=>b.disabled=true);root.querySelector('.showcase-error').hidden=false;paint();});
 on(document,'visibilitychange',sync);on(motion,'change',()=>{optedIn=false;sync();});on(window,'pagehide',()=>{video.pause();});
 on(window,'pageshow',()=>{if(root.isConnected)sync();});paint();
 return {destroy};
}
