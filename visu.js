/* VISUELS : images générées en direct par la musique (notes des 8 pistes + spectre du master).
   Toucher l'écran = scène suivante, glisser = couleur. Léger pour ne pas gêner l'audio (≈30 i/s, résolution réduite). */
(function(){
'use strict';
const T=window.TRK;if(!T)return;
const $=s=>document.querySelector(s);
const SC=['ÉCLATS','SPECTRE','TUNNEL','PIXELS','LISSAJOUS','PLUIE'];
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
function hit(t,i,n,v,ins){if(root.hidden)return;S.q.push({t,i,n,v});if(S.q.length>256)S.q.splice(0,64)}
function onNote(e){const v=e.v/255,drum=e.n<0,p=drum?((-e.n-1)/8):clampN((e.n-24)/72);
 const sc=SC[S.sc];
 if(sc==='ÉCLATS'){const cx=W*(.1+.8*p),cy=H*(.25+.5*((e.i+.5)/8));S.rings.push({x:cx,y:cy,r:4,c:e.i,a:1});const n=8+Math.round(v*24);for(let k=0;k<n;k++){const an=Math.random()*6.283,sp=rnd(1,6)*(.5+v)*W/400;S.parts.push({x:cx,y:cy,vx:Math.cos(an)*sp,vy:Math.sin(an)*sp,l:1,c:e.i})}}
 else if(sc==='TUNNEL')S.tun.push({z:1,c:e.i,s:drum?4:3+Math.round(p*5),r:Math.random()*6.283,v});
 else if(sc==='PIXELS'){grid();const g=S.cells,cx=Math.floor(p*g.w),cy=Math.floor((e.i+.5)/8*g.h);for(let k=0;k<5;k++){const a=(cx+[0,1,-1,0,0][k]+g.w)%g.w,b=(cy+[0,0,0,1,-1][k]+g.h)%g.h;g.c[b*g.w+a]=1;g.k[b*g.w+a]=e.i}}
 else if(sc==='PLUIE'){S.drops.push({x:W*(.05+.9*p),y:-10,vy:H/90*(.6+v),c:e.i,len:H*(.05+.15*v)})}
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
 case'PLUIE':{x.fillStyle='rgba(0,0,0,.22)';x.fillRect(0,0,W,H);x.lineCap='round';S.drops=S.drops.filter(d=>d.y-d.len<H);
  for(const d of S.drops){d.y+=d.vy;const g=x.createLinearGradient(0,d.y-d.len,0,d.y);g.addColorStop(0,col(d.c,50,0));g.addColorStop(1,col(d.c,70,1));x.strokeStyle=g;x.lineWidth=Math.max(2,W/150);x.beginPath();x.moveTo(d.x,d.y-d.len);x.lineTo(d.x,d.y);x.stroke()}
  if(hasA){const N=48,bw=W/N;for(let k=0;k<N;k++){const v=fd[Math.floor(Math.pow(k/N,1.5)*fd.length*.6)]/255;x.fillStyle=col(Math.floor(k/6),40+v*30,.7);x.fillRect(k*bw+1,H-v*H*.2,bw-2,v*H*.2)}}break}
 }
}
let raf=0,odd=0;function loop(){if(root.hidden){raf=0;return}if(odd^=1){size();frame()}raf=requestAnimationFrame(loop)}

function setSc(k){S.sc=(k+SC.length)%SC.length;$('#vnm').textContent=SC[S.sc];x.fillStyle='#000';x.fillRect(0,0,W,H);S.parts=[];S.rings=[];S.tun=[];S.drops=[];S.cells=null;try{localStorage.setItem('tracker.visu',S.sc)}catch(e){}}
try{S.sc=+localStorage.getItem('tracker.visu')||0}catch(e){}
let hideT=0;function showBar(){$('#visu .vb').classList.remove('off');clearTimeout(hideT);if(!S.bar)hideT=setTimeout(()=>$('#visu .vb').classList.add('off'),2500)}
let ds=null;
cv.addEventListener('pointerdown',e=>{ds={x:e.clientX,y:e.clientY,h:S.hue,m:false};showBar()});
cv.addEventListener('pointermove',e=>{if(!ds)return;const dx=e.clientX-ds.x;if(Math.abs(dx)>10)ds.m=true;if(ds.m)S.hue=((ds.h+dx/2)%360+360)%360});
cv.addEventListener('pointerup',e=>{if(ds&&!ds.m){/* tap : petite explosion au doigt + note fantôme */const r=cv.getBoundingClientRect(),k=W/r.width;const fx=(e.clientX-r.left)*k,fy=(e.clientY-r.top)*k;
 if(SC[S.sc]==='ÉCLATS'||SC[S.sc]==='PLUIE'){onNote({i:Math.floor(fy/H*8),n:24+fx/W*72,v:200})}else setSc(S.sc+1)}ds=null});
$('#vnx').onclick=()=>setSc(S.sc+1);$('#vpv').onclick=()=>setSc(S.sc-1);
$('#vpl').onclick=()=>{T.songToggle();setTimeout(()=>$('#vpl').textContent=T.isPlaying()?'■':'▶',50)};
$('#vhd').onclick=()=>{S.bar=!S.bar;showBar();try{if(!S.bar&&!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{})}catch(e){}};
$('#vxt').onclick=()=>T.setMode('trk');
function help(){T.openMod(`<h2>Visuels</h2><dl><dt>Le principe</dt><dd>Les images sont créées en direct par la musique : chaque note de chaque piste (une couleur par piste) et le spectre du son.</dd>
<dt>Les scènes</dt><dd>ÉCLATS : chaque note explose (gauche = grave, droite = aigu, hauteur = piste). SPECTRE : rosace des fréquences qui pulse sur les basses. TUNNEL : une forme par note, plus de côtés quand c'est aigu. PIXELS : les notes sèment un jeu de la vie en pixel art. LISSAJOUS : la forme d'onde tracée contre elle-même. PLUIE : chaque note tombe en goutte de lumière.</dd>
<dt>Les gestes</dt><dd>◀ / ▶▶ : changer de scène (toucher l'image aussi, sauf ÉCLATS et PLUIE où toucher fait une note visuelle). Glisser à gauche ou à droite : changer les couleurs. ⛶ : masquer la barre et passer en plein écran. ✕ : retour au tracker, la lecture continue.</dd></dl><div class="row"><button data-x>Fermer</button></div>`)}
window.VISU={hit,help,show:on=>{root.hidden=!on;if(on){S.bar=true;showBar();size();setSc(S.sc);$('#vpl').textContent=T.isPlaying()?'■':'▶';if(!raf)loop()}}};
})();
