/* VISUELS : images générées en direct par la musique (notes des 8 pistes + spectre du master).
   Toucher l'écran = scène suivante, glisser = couleur. Léger pour ne pas gêner l'audio (≈30 i/s, résolution réduite). */
(function(){
'use strict';
const T=window.TRK;if(!T)return;
const $=s=>document.querySelector(s);
const SC=['ÉCLATS','SPECTRE','TUNNEL','PIXELS','LISSAJOUS','PLUIE','FEUX','MILKDROP','PLASMA','KALÉIDO','ONDES'];
const S={sc:0,hue:0,q:[],parts:[],rings:[],cells:null,tun:[],drops:[],energy:0,bass:0,last:[],bar:true,t:0,t0:performance.now()};
const css=`#visu{position:fixed;inset:0;z-index:30;background:#000;display:flex;flex-direction:column}
#visu[hidden]{display:none}#vcv{flex:1;width:100%;min-height:0;display:block;touch-action:none}
#visu .vb{position:absolute;left:0;right:0;top:0;display:flex;gap:6px;padding:8px;align-items:center;background:linear-gradient(#000c,#0000);transition:opacity .3s}
#visu .vb.off{opacity:0;pointer-events:none}
#visu button{min-height:38px;padding:0 11px;border:1px solid #fff3;border-radius:8px;background:#0008;color:#fff;font:700 12px 'JetBrains Mono',monospace}
#visu .nm{flex:1;text-align:center;color:#fff;font:700 13px 'JetBrains Mono',monospace;letter-spacing:.1em}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const root=document.createElement('div');root.id='visu';root.hidden=true;
root.innerHTML='<canvas id="vcv"></canvas><div class="vb"><button id="vxt">✕</button><button id="vpl">▶</button><button id="vpv">◀</button><span class="nm" id="vnm"></span><button id="vnx">▶▶</button><button id="vhd">⛶</button></div>';
document.body.appendChild(root);
const cv=$('#vcv'),x=cv.getContext('2d');let W=0,H=0;
function size(){const r=Math.min(devicePixelRatio||1,1.5);W=Math.round(cv.clientWidth*r);H=Math.round(cv.clientHeight*r);if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;x.fillStyle='#000';x.fillRect(0,0,W,H);S.cells=null}}
const col=(i,l=60,a=1)=>`hsla(${(S.hue+i*45)%360},90%,${l}%,${a})`;
const rnd=(a,b)=>a+Math.random()*(b-a);

/* notes reçues du tracker (horodatées audio) */
function hit(t,i,n,v,ins){if(root.hidden)return;if(SC[S.sc]==='FEUX'){fwLaunch(t,i,n,v);return}S.q.push({t,i,n,v});if(S.q.length>256)S.q.splice(0,64)}
/* FEU D'ARTIFICE : la fusée part dès que la note est programmée et éclate pile à son heure */
const FW={rk:[],pt:[],flash:0,sky:null};
function fwLaunch(t,i,n,v,now){const ac=T.ac;now=now!=null?now:ac?ac.currentTime:0;const drum=n<0,pad=drum?-n-1:-1,p=drum?.5+(Math.random()-.5)*.6:clampN((n-24)/60);
 const dt=Math.max(.12,t-now),tx=W*(.1+.8*p)+(Math.random()-.5)*W*.06,ty=H*(drum?(pad===0?.28:.45+Math.random()*.15):(.12+.45*(1-clampN((n-36)/48))));
 FW.rk.push({x:tx+(Math.random()-.5)*W*.05,y:H*.97,tx,ty,t0:performance.now(),dur:dt*1000,c:i,v:v/255,kind:drum?(pad===0?'big':pad===1?'crackle':'spark'):(v>200?'ring':'peony')})}
function fwBurst(r){const m=Math.min(W,H),N=r.kind==='big'?140:r.kind==='spark'?14:r.kind==='crackle'?60:50+Math.round(r.v*50),sp=m/(r.kind==="big"?70:r.kind==="spark"?220:110)*(.6+r.v*.6),h=(S.hue+r.c*45+Math.random()*20)%360;
 for(let k=0;k<N;k++){const an=k/N*6.283+Math.random()*.2,f=r.kind==='ring'?1:Math.sqrt(Math.random());FW.pt.push({x:r.tx,y:r.ty,px:r.tx,py:r.ty,vx:Math.cos(an)*sp*f,vy:Math.sin(an)*sp*f,l:1,dec:r.kind==='spark'?.04:.012+Math.random()*.008,h:r.kind==='big'?(h+k%3*40)%360:h,tw:r.kind==='crackle'})}
 if(r.kind==='big')FW.flash=.35}
function fwSky(){const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#02030a');gr.addColorStop(1,'#0b1026');g.fillStyle=gr;g.fillRect(0,0,W,H);
 g.fillStyle='#fff';for(let k=0;k<120;k++){g.globalAlpha=Math.random()*.6;g.fillRect(Math.random()*W,Math.random()*H*.8,1.5,1.5)}g.globalAlpha=1;
 g.fillStyle='#030406';let xx=0;while(xx<W){const h2=H*(.05+Math.random()*.07),w2=h2*.55;for(let k=0;k<3;k++){const yy=H-h2*(k*.3);g.beginPath();g.moveTo(xx+w2/2,yy-h2*(.45+(2-k)*.05)-h2*.25);g.lineTo(xx-w2*.05*k,yy);g.lineTo(xx+w2*(1+.05*k),yy);g.fill()}xx+=w2*(.7+Math.random()*.6)}
 g.fillRect(0,H-H*.012,W,H*.012);FW.sky=c}
function onNote(e){const v=e.v/255,drum=e.n<0,p=drum?((-e.n-1)/8):clampN((e.n-24)/72);
 const sc=SC[S.sc];
 if(sc==='ÉCLATS'){const cx=W*(.1+.8*p),cy=H*(.25+.5*((e.i+.5)/8));S.rings.push({x:cx,y:cy,r:4,c:e.i,a:1});const n=8+Math.round(v*24);for(let k=0;k<n;k++){const an=Math.random()*6.283,sp=rnd(1,6)*(.5+v)*W/400;S.parts.push({x:cx,y:cy,vx:Math.cos(an)*sp,vy:Math.sin(an)*sp,l:1,c:e.i})}}
 else if(sc==='TUNNEL')S.tun.push({z:1,c:e.i,s:drum?4:3+Math.round(p*5),r:Math.random()*6.283,v});
 else if(sc==='PIXELS'){grid();const g=S.cells,cx=Math.floor(p*g.w),cy=Math.floor((e.i+.5)/8*g.h);for(let k=0;k<5;k++){const a=(cx+[0,1,-1,0,0][k]+g.w)%g.w,b=(cy+[0,0,0,1,-1][k]+g.h)%g.h;g.c[b*g.w+a]=1;g.k[b*g.w+a]=e.i}}
 else if(sc==='PLUIE'){S.drops.push({x:W*(.05+.9*p),y:-10,vy:H/90*(.6+v),c:e.i,len:H*(.05+.15*v)})}
 if(isGL(sc))glNote(e.i,p,v);
 S.last[e.i]=1;S.energy=Math.min(1.5,S.energy+v*.25);if(drum&&-e.n-1===0||!drum&&e.n<40)S.bass=1}
const clampN=v=>v<0?0:v>1?1:v;
function grid(){if(S.cells&&S.cells.w)return;const w=48,h=Math.max(24,Math.round(48*H/W));S.cells={w,h,c:new Uint8Array(w*h),k:new Uint8Array(w*h),f:new Float32Array(w*h),gen:0}}

let fd=null,td=null;
function audio(){const a=T.ana;if(!a)return null;fd=fd||new Uint8Array(a.frequencyBinCount);td=td||new Uint8Array(a.fftSize);a.getByteFrequencyData(fd);a.getByteTimeDomainData(td);return true}

function frame(){
 const ac=T.ac,now=ac?ac.currentTime:0;while(S.q.length&&S.q[0].t<=now)onNote(S.q.shift());
 const hasA=audio();let lo=0;if(hasA){for(let i=1;i<8;i++)lo+=fd[i];lo/=7*255}
 S.energy*=.92;S.bass*=.85;S.last=S.last.map(v=>v*.9);
 const sc=SC[S.sc],m=Math.min(W,H);
 switch(sc){
 case'ÉCLATS':{x.fillStyle='rgba(0,0,0,.18)';x.fillRect(0,0,W,H);x.globalCompositeOperation='lighter';
  S.parts=S.parts.filter(p=>(p.l-=.02)>0);for(const p of S.parts){p.x+=p.vx;p.y+=p.vy;p.vy+=.04;x.fillStyle=col(p.c,60,p.l);x.fillRect(p.x,p.y,3,3)}
  S.rings=S.rings.filter(r=>(r.a-=.025)>0);x.lineWidth=2;for(const r of S.rings){r.r+=m/120;x.strokeStyle=col(r.c,65,r.a);x.beginPath();x.arc(r.x,r.y,r.r,0,6.283);x.stroke()}
  x.globalCompositeOperation='source-over';break}
 case'SPECTRE':{x.fillStyle='rgba(0,0,0,.25)';x.fillRect(0,0,W,H);if(!hasA)break;const cx=W/2,cy=H/2,R=m*(.15+.08*lo+.05*S.bass),N=96,rot=performance.now()/4000;
  x.lineWidth=Math.max(2,m/180);for(let k=0;k<N;k++){const b=Math.floor(Math.pow(k/N,1.6)*fd.length*.7),v=fd[b]/255,an=rot+k/N*6.283;
   for(const sg of[1,-1]){const a2=sg>0?an:-an+Math.PI;x.strokeStyle=`hsla(${(S.hue+k*3.75)%360},90%,${40+v*30}%,${.4+v*.6})`;x.beginPath();x.moveTo(cx+Math.cos(a2)*R,cy+Math.sin(a2)*R);x.lineTo(cx+Math.cos(a2)*(R+v*m*.35),cy+Math.sin(a2)*(R+v*m*.35));x.stroke()}}
  x.fillStyle=col(0,45,.08+S.bass*.25);x.beginPath();x.arc(cx,cy,R*.9,0,6.283);x.fill();break}
 case'TUNNEL':{x.fillStyle='rgba(0,0,0,.3)';x.fillRect(0,0,W,H);const cx=W/2+Math.sin(performance.now()/1700)*W*.05,cy=H/2+Math.cos(performance.now()/2300)*H*.05;
  if(S.tun.length<3&&Math.random()<.05)S.tun.push({z:1,c:Math.floor(Math.random()*8),s:6,r:0,v:.3});
  S.tun=S.tun.filter(o=>(o.z*=.965+.01*(1-S.energy))>.07);if(S.tun.length>40)S.tun.splice(0,S.tun.length-40);for(const o of S.tun){const r=m*.06/o.z,a=Math.min(1,(1-o.z)*3)*Math.min(1,(o.z-.07)*8);o.r+=.01+o.v*.02;
   x.strokeStyle=col(o.c,55+o.v*20,a);x.lineWidth=Math.max(1,r/25);x.beginPath();for(let k=0;k<=o.s;k++){const an=o.r+k/o.s*6.283;k?x.lineTo(cx+Math.cos(an)*r,cy+Math.sin(an)*r):x.moveTo(cx+Math.cos(an)*r,cy+Math.sin(an)*r)}x.stroke()}break}
 case'PIXELS':{grid();const g=S.cells,cw=W/g.w,ch=H/g.h;
  if(++S.t%4===0){const n=new Uint8Array(g.w*g.h);for(let y=0;y<g.h;y++)for(let xx=0;xx<g.w;xx++){let c=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx||dy)c+=g.c[((y+dy+g.h)%g.h)*g.w+(xx+dx+g.w)%g.w];const i=y*g.w+xx;n[i]=g.c[i]?(c===2||c===3?1:0):c===3?1:0;if(n[i]&&!g.c[i]){/* naissance : hérite d'un voisin */for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const j=((y+dy+g.h)%g.h)*g.w+(xx+dx+g.w)%g.w;if(g.c[j])g.k[i]=g.k[j]}}}g.c=n}
  x.fillStyle='#000';x.fillRect(0,0,W,H);for(let i=0;i<g.c.length;i++){g.f[i]=g.c[i]?1:g.f[i]*.85;if(g.f[i]>.03){x.fillStyle=col(g.k[i],30+g.f[i]*35,g.f[i]);x.fillRect((i%g.w)*cw+1,Math.floor(i/g.w)*ch+1,cw-2,ch-2)}}break}
 case'LISSAJOUS':{x.fillStyle='rgba(0,0,0,.2)';x.fillRect(0,0,W,H);if(!hasA)break;const n=td.length,d=Math.floor(n/4),cx=W/2,cy=H/2,k=m*.45*(1+S.bass*.2);
  x.lineWidth=Math.max(1.5,m/300);x.strokeStyle=col(Math.floor(performance.now()/3000)%8,60,.9);x.beginPath();for(let i=0;i<n-d;i+=2){const a=(td[i]-128)/128,b=(td[i+d]-128)/128;i?x.lineTo(cx+a*k,cy+b*k):x.moveTo(cx+a*k,cy+b*k)}x.stroke();break}
 case'FEUX':{if(!FW.sky||FW.sky.width!==W||FW.sky.height!==H)fwSky();x.globalAlpha=.45;x.drawImage(FW.sky,0,0);x.globalAlpha=1;
  if(FW.flash>.01){x.fillStyle=`rgba(255,240,220,${FW.flash})`;x.fillRect(0,0,W,H);FW.flash*=.8}
  const pn=performance.now();x.globalCompositeOperation='lighter';x.lineCap='round';
  FW.rk=FW.rk.filter(r=>{const k=Math.min(1,(pn-r.t0)/r.dur),e2=1-Math.pow(1-k,2),nx=r.x+(r.tx-r.x)*e2,ny=r.y+(r.ty-r.y)*e2;
   x.strokeStyle=`hsla(${(S.hue+r.c*45)%360},80%,75%,.9)`;x.lineWidth=Math.max(2,W/220);x.beginPath();x.moveTo(nx,ny);x.lineTo(nx-(r.tx-r.x)*.08,ny+(r.y-r.ty)*.08);x.stroke();
   if(k>=1){fwBurst(r);return false}return true});
  const g=Math.min(W,H)/9000*2.2;FW.pt=FW.pt.filter(p=>(p.l-=p.dec)>0);if(FW.pt.length>2500)FW.pt.splice(0,FW.pt.length-2500);
  for(const p of FW.pt){p.px=p.x;p.py=p.y;p.vx*=.975;p.vy=p.vy*.975+g;p.x+=p.vx;p.y+=p.vy;const a=p.tw?(Math.random()<.5?p.l:0):p.l;if(a<=0)continue;
   x.strokeStyle=`hsla(${p.h},95%,${45+p.l*20}%,${a})`;x.lineWidth=Math.max(1.5,W/300)*(.5+p.l);x.beginPath();x.moveTo(p.px,p.py);x.lineTo(p.x,p.y);x.stroke()}
  x.globalCompositeOperation='source-over';break}
 case'PLUIE':{x.fillStyle='rgba(0,0,0,.22)';x.fillRect(0,0,W,H);x.lineCap='round';S.drops=S.drops.filter(d=>d.y-d.len<H);
  for(const d of S.drops){d.y+=d.vy;const g=x.createLinearGradient(0,d.y-d.len,0,d.y);g.addColorStop(0,col(d.c,50,0));g.addColorStop(1,col(d.c,70,1));x.strokeStyle=g;x.lineWidth=Math.max(2,W/150);x.beginPath();x.moveTo(d.x,d.y-d.len);x.lineTo(d.x,d.y);x.stroke()}
  if(hasA){const N=48,bw=W/N;for(let k=0;k<N;k++){const v=fd[Math.floor(Math.pow(k/N,1.5)*fd.length*.6)]/255;x.fillStyle=col(Math.floor(k/6),40+v*30,.7);x.fillRect(k*bw+1,H-v*H*.2,bw-2,v*H*.2)}}break}
 }
}
/* ---------- scènes GPU : MILKDROP (Butterchurn, MIT) et shaders maison pilotés note par note ---------- */
const GLSC={PLASMA:1,'KALÉIDO':1,ONDES:1},isGL=n=>!!GLSC[n],isMilk=n=>n==='MILKDROP';
const mkC=id=>{const c=document.createElement('canvas');c.id=id;c.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';root.insertBefore(c,root.querySelector('.vb'));return c};
const cvG=mkC('vgl'),cvB=mkC('vbc');
const G={gl:null,pr:{},buf:null,te:new Float32Array(8),tp:new Float32Array(8).fill(.5),rp:new Float32Array(48),ri:0};
const FS={
common:`precision mediump float;uniform vec2 R;uniform float T,B,H;uniform float E[8];uniform float Q[8];uniform vec4 RP[12];
vec3 hsv(float h,float s,float v){vec3 k=clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);return v*mix(vec3(1.),k,s);}`,
PLASMA:`void main(){vec2 u=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);vec3 c=vec3(0.);
 for(int i=0;i<8;i++){float fi=float(i),f=8.+Q[i]*40.,a=.12+E[i];
  vec2 o=vec2(sin(T*.3+fi*1.7),cos(T*.23+fi*2.3))*.45;float d=length(u-o);
  float w=sin(d*f-T*(1.+fi*.2))*.5+.5;c+=hsv(H+fi/8.,.85,1.)*pow(w,10.)*a*.8;}
 c+=hsv(H+.5,.6,1.)*B*.25*(1.-length(u));gl_FragColor=vec4(c,1.);}`,
'KALÉIDO':`void main(){vec2 u=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);float r=length(u),a=atan(u.y,u.x);
 float n=6.+floor(B*3.)*2.,s=6.2832/n;a=abs(mod(a+T*.1,s)-s*.5);vec2 p=vec2(cos(a),sin(a))*r;
 vec3 c=vec3(0.);for(int i=0;i<8;i++){float fi=float(i);vec2 q=p*(3.+Q[i]*6.)+vec2(T*.2+fi,fi*1.3);
  float v=abs(sin(q.x+sin(q.y*1.3+T*.5)))*E[i];c+=hsv(H+fi/8.+r*.3,.85,1.)*smoothstep(.75,1.,v+.25*E[i]);}
 c*=1.2-r*.8;c+=hsv(H,.5,1.)*B*.15/(r+.2)*.2;gl_FragColor=vec4(c,1.);}`,
ONDES:`void main(){vec2 u=(gl_FragCoord.xy-.5*R)/min(R.x,R.y);vec3 c=vec3(0.);
 for(int i=0;i<12;i++){vec4 r=RP[i];if(r.z<0.||r.z>4.)continue;float d=length(u-r.xy),k=d-r.z*.35;
  float w=exp(-k*k*900.)*exp(-r.z*1.1);c+=hsv(H+r.w/8.,.8,1.)*w*1.3+hsv(H+r.w/8.+.1,.9,.7)*exp(-d*40.)*exp(-r.z*5.);}
 c+=hsv(H+.6,.7,.15)*(.5+.5*sin(u.y*6.+T))*B;gl_FragColor=vec4(c,1.);}`};
function glInit(){if(G.gl)return G.gl;const gl=cvG.getContext('webgl',{antialias:false,alpha:false,preserveDrawingBuffer:false});if(!gl)return null;G.gl=gl;
 const sh=(t,src)=>{const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.warn(gl.getShaderInfoLog(s));return s};
 const vs='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
 for(const k in GLSC){const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,vs));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FS.common+FS[k]));gl.linkProgram(p);
  const U={};['R','T','B','H','E','Q','RP'].forEach(n=>U[n]=gl.getUniformLocation(p,n));G.pr[k]={p,U}}
 G.buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,G.buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);return gl}
function glFrame(name){const gl=glInit();if(!gl)return;const k=.6,w=Math.round(cvG.clientWidth*k),h=Math.round(cvG.clientHeight*k);if(cvG.width!==w||cvG.height!==h){cvG.width=w;cvG.height=h}
 gl.viewport(0,0,w,h);const P=G.pr[name];gl.useProgram(P.p);gl.bindBuffer(gl.ARRAY_BUFFER,G.buf);const loc=gl.getAttribLocation(P.p,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const now=(performance.now()-S.t0)/1000;for(let i=0;i<12;i++)if(G.rp[i*4+2]>=0)G.rp[i*4+2]+=1/30;
 const U=P.U;gl.uniform2f(U.R,w,h);gl.uniform1f(U.T,now);gl.uniform1f(U.B,S.bass);gl.uniform1f(U.H,S.hue/360);gl.uniform1fv(U.E,G.te);gl.uniform1fv(U.Q,G.tp);gl.uniform4fv(U.RP,G.rp);
 gl.drawArrays(gl.TRIANGLES,0,3);for(let i=0;i<8;i++)G.te[i]*=.93}
G.rp.fill(-1);
function glNote(i,p,v){G.te[i]=Math.min(1.2,G.te[i]+.3+v*.6);G.tp[i]=p;const j=(G.ri++%12)*4;G.rp[j]=(p-.5)*1.4;G.rp[j+1]=((i+.5)/8-.5)*-1.4;G.rp[j+2]=0;G.rp[j+3]=i}
/* MilkDrop */
const M={st:0,viz:null,keys:[],P:null,cur:0,next:0,name:''};
const load=src=>new Promise((res,rej)=>{const e=document.createElement('script');e.src=src;e.onload=res;e.onerror=()=>rej(src);document.head.appendChild(e)});
async function milkInit(){if(M.st)return;M.st=1;$('#vnm').textContent='CHARGEMENT…';
 try{T.initAudio();if(!T.ac)throw'audio';if(!document.createElement('canvas').getContext('webgl2'))throw'webgl2';
  if(!window.butterchurn)await load('milk/butterchurn.min.js');if(!window.butterchurnPresets)await load('milk/presets.min.js');
  const bc=window.butterchurn.default||window.butterchurn,bp=window.butterchurnPresets.default||window.butterchurnPresets;M.P=bp.getPresets();M.keys=Object.keys(M.P).sort();
  M.viz=bc.createVisualizer(T.ac,cvB,{width:320,height:320,pixelRatio:1,textureRatio:1});M.viz.connectAudio(T.master);M.st=2;
  let c=0;try{c=+localStorage.getItem('tracker.milk')||Math.floor(Math.random()*M.keys.length)}catch(e){}milkGo(c,0)}
 catch(e){M.st=-1;console.warn('MilkDrop',e);T.toast(e==='webgl2'?'MILKDROP : WEBGL 2 INDISPONIBLE':'MILKDROP : CHARGEMENT IMPOSSIBLE');}
 if(isMilk(SC[S.sc]))$('#vnm').textContent=nmTxt()}
function milkGo(k,blend){if(M.st!==2)return;M.cur=(k+M.keys.length)%M.keys.length;M.name=M.keys[M.cur];M.viz.loadPreset(M.P[M.name],blend);M.next=performance.now()+milkPer();
 try{localStorage.setItem('tracker.milk',M.cur)}catch(e){}$('#vnm').textContent=nmTxt()}
const milkPer=()=>60/T.P.bpm*4*8*1000;/* changement auto toutes les 8 mesures pendant la lecture */
const nmTxt=()=>{const n=SC[S.sc];if(isMilk(n)&&M.st===2)return(M.cur+1)+'/'+M.keys.length+' '+M.name.replace(/\s+/g,' ').slice(0,26);return n};
function milkFrame(){if(M.st!==2)return;const k=Math.min(devicePixelRatio||1,1)*.8,w=Math.round(cvB.clientWidth*k),h=Math.round(cvB.clientHeight*k);
 if(cvB.width!==w||cvB.height!==h){cvB.width=w;cvB.height=h;M.viz.setRendererSize(w,h)}
 if(T.isPlaying()&&performance.now()>M.next)milkGo(M.cur+1+Math.floor(Math.random()*5),2.5);M.viz.render()}

let raf=0,odd=0;function loop(){if(root.hidden){raf=0;return}const n=SC[S.sc];if(isMilk(n)){const ac=T.ac;if(ac)while(S.q.length&&S.q[0].t<=ac.currentTime)S.q.shift();milkFrame()}else if(odd^=1){if(isGL(n)){const ac=T.ac,now=ac?ac.currentTime:0;while(S.q.length&&S.q[0].t<=now)onNote(S.q.shift());S.bass*=.85;glFrame(n)}else{size();frame()}}raf=requestAnimationFrame(loop)}

function setSc(k){S.sc=(k+SC.length)%SC.length;const n=SC[S.sc];cvG.style.display=isGL(n)?'block':'none';cvB.style.display=isMilk(n)?'block':'none';if(isMilk(n))milkInit();$('#vnm').textContent=nmTxt();x.fillStyle='#000';x.fillRect(0,0,W,H);S.parts=[];S.rings=[];S.tun=[];S.drops=[];S.cells=null;FW.rk=[];FW.pt=[];try{localStorage.setItem('tracker.visu',S.sc)}catch(e){}}
try{S.sc=+localStorage.getItem('tracker.visu')||0}catch(e){}
let hideT=0;function showBar(){$('#visu .vb').classList.remove('off');clearTimeout(hideT);if(!S.bar)hideT=setTimeout(()=>$('#visu .vb').classList.add('off'),2500)}
let ds=null;
cv.addEventListener('pointerdown',e=>{ds={x:e.clientX,y:e.clientY,h:S.hue,m:false};showBar()});
cv.addEventListener('pointermove',e=>{if(!ds)return;const dx=e.clientX-ds.x;if(Math.abs(dx)>10)ds.m=true;if(ds.m)S.hue=((ds.h+dx/2)%360+360)%360});
cv.addEventListener('pointerup',e=>{if(ds&&!ds.m){/* tap : petite explosion au doigt + note fantôme */const r=cv.getBoundingClientRect(),k=W/r.width;const fx=(e.clientX-r.left)*k,fy=(e.clientY-r.top)*k;
 const n=SC[S.sc],r2=cv.getBoundingClientRect(),px=(e.clientX-r2.left)/r2.width,py=(e.clientY-r2.top)/r2.height;if(isMilk(n)){milkGo(M.cur+(px<.3?-1:1),1.5)}else if(n==='ONDES'||n==='PLASMA'||n==='KALÉIDO'){onNote({i:Math.min(7,Math.floor(py*8)),n:24+px*72,v:200})}else if(n==='FEUX'){const ac=T.ac,nw=ac?ac.currentTime:0;fwLaunch(nw+.5,Math.floor(Math.random()*8),24+px*60,220,nw)}else if(n==='ÉCLATS'||n==='PLUIE'){onNote({i:Math.floor(fy/H*8),n:24+fx/W*72,v:200})}else setSc(S.sc+1)}ds=null});
$('#vnx').onclick=()=>setSc(S.sc+1);$('#vpv').onclick=()=>setSc(S.sc-1);
$('#vpl').onclick=()=>{T.songToggle();setTimeout(()=>$('#vpl').textContent=T.isPlaying()?'■':'▶',50)};
$('#vhd').onclick=()=>{S.bar=!S.bar;showBar();try{if(!S.bar&&!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{})}catch(e){}};
$('#vxt').onclick=()=>T.setMode('trk');
function help(){T.openMod(`<h2>Visuels</h2><dl><dt>Le principe</dt><dd>Les images sont créées en direct par la musique : chaque note de chaque piste (une couleur par piste) et le spectre du son.</dd>
<dt>Les scènes</dt><dd>ÉCLATS : chaque note explose (gauche = grave, droite = aigu, hauteur = piste). SPECTRE : rosace des fréquences qui pulse sur les basses. TUNNEL : une forme par note, plus de côtés quand c'est aigu. PIXELS : les notes sèment un jeu de la vie en pixel art. LISSAJOUS : la forme d'onde tracée contre elle-même. PLUIE : chaque note tombe en goutte de lumière. FEUX : un feu d'artifice calé sur le morceau, chaque fusée éclate pile sur sa note (aigu = plus haut, gauche = grave), le kick tire une grosse bombe qui illumine le ciel, la caisse claire crépite, le charley fait des étincelles ; toucher le ciel tire une fusée. MILKDROP : le visualiseur de Winamp (Butterchurn), une centaine de presets ; toucher à droite = suivant, à gauche = précédent, changement automatique toutes les 8 mesures pendant la lecture. PLASMA, KALÉIDO, ONDES : shaders maison calculés par la carte graphique, chaque piste y a son motif et sa couleur, la hauteur des notes change la forme.</dd>
<dt>Les gestes</dt><dd>◀ / ▶▶ : changer de scène (toucher l'image aussi, sauf ÉCLATS et PLUIE où toucher fait une note visuelle). Glisser à gauche ou à droite : changer les couleurs. ⛶ : masquer la barre et passer en plein écran. ✕ : retour au tracker, la lecture continue.</dd></dl><div class="row"><button data-x>Fermer</button></div>`)}
window.VISU={hit,help,show:on=>{root.hidden=!on;if(on){S.bar=true;showBar();size();setSc(S.sc);$('#vpl').textContent=T.isPlaying()?'■':'▶';if(!raf)loop()}}};
})();
