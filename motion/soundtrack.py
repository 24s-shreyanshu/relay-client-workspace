"""Original low-volume ambient score; no sampled or third-party audio."""
import math,random,struct,wave
from pathlib import Path
random.seed(241214)
rate=48000;duration=7.4
out=Path('work/rebrand/intro-score.wav');out.parent.mkdir(parents=True,exist_ok=True)
def smooth(v):v=max(0,min(1,v));return v*v*(3-2*v)
low=0;buf=bytearray()
for i in range(round(rate*duration)):
 t=i/rate;fade=smooth(t/.9)*(1-smooth((t-6.5)/.9))
 noise=random.uniform(-1,1);low=.994*low+.006*noise
 pad=sum(math.sin(2*math.pi*f*t+.05*math.sin(t*.4+k))*(.5 if k>1 else 1) for k,f in enumerate([110,164.8138,220,277.1826]))*.025
 riser=math.sin(2*math.pi*(140*t+22*t*t))*.009*math.exp(-((t-2.6)/.8)**2)
 resolve=sum(math.sin(2*math.pi*f*t) for f in [440,554.365,659.255])*.008*smooth((t-3.8)/.5)*math.exp(-max(0,t-4.3)*.75)
 air=low*.12;v=(pad+air+riser+resolve)*fade
 stereo=[v+low*.007*math.sin(t*.6),v-low*.007*math.sin(t*.6)]
 for sample in stereo:buf+=struct.pack('<h',int(max(-1,min(1,sample))*32767))
with wave.open(str(out),'wb')as w:w.setparams((2,2,rate,0,'NONE','not compressed'));w.writeframes(buf)
print('Original ambient score rendered: 7.4 seconds.')
