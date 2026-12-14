import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=resolve('.'),out=resolve('public'),duration=7.4,fps=60;
const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!path.startsWith(root+'/'))throw 0;const mime={'.html':'text/html','.js':'text/javascript','.woff2':'font/woff2'}[extname(path)]||'application/octet-stream';const content=await readFile(path);res.writeHead(200,{'Content-Type':mime});res.end(content);}catch{res.writeHead(404);res.end();}}).listen(0,'127.0.0.1');await once(server,'listening');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
try{
 await mkdir('work/rebrand',{recursive:true});const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/motion/intro.html');await page.waitForFunction(()=>window.filmReady);
 for(const [name,width,height]of [['workmanagvi-intro',1600,900],['workmanagvi-intro-portrait',960,1280]]){
  await page.setViewportSize({width,height});await page.evaluate(([w,h])=>window.configure(w,h),[width,height]);
  const encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-r',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',out+'/'+name+'.mp4'],{stdio:['pipe','inherit','inherit']});let failed;encoder.once('error',e=>failed=e);const finished=once(encoder,'exit');
  for(let frame=0;frame<duration*fps;frame++){
   const data=await page.evaluate(t=>{window.renderFrame(t);return document.querySelector('canvas').toDataURL('image/jpeg',.95).split(',')[1];},frame/fps);
   if(failed)throw failed;if(!encoder.stdin.write(Buffer.from(data,'base64')))await once(encoder.stdin,'drain');
   if(frame%120===0)console.log(name+': '+frame+'/'+duration*fps+' frames');
  }
  encoder.stdin.end();const [code]=await finished;if(code!==0)throw new Error('Video encoding failed');console.log(name+' encoded: '+duration+' seconds / '+fps+' fps');
 }
 for(const t of [.8,2.3,3.7,5.9]){await page.setViewportSize({width:1600,height:900});await page.evaluate(()=>window.configure(1600,900));await page.evaluate(t=>window.renderFrame(t),t);await page.screenshot({path:'work/rebrand/frame-'+t+'.png'});}
}finally{await browser.close();await new Promise(r=>server.close(r));}
