/* MATRICE façon OXI E16 : 16 encodeurs, chacun relie une source (manuel, LFO, enveloppe, hasard, boucle de
   mouvement) à une destination (paramètre d'un instrument ou du mixeur). Les anneaux de LEDs montrent la
   modulation en temps réel. Les réglages sont gardés dans le projet (P.mx). */
(function(){
'use strict';
const T=window.TRK;if(!T)return;
const $=s=>document.querySelector(s);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const esc=s=>T.esc(String(s));
const COL=['#e8ecf3','#4fd8ff','#ffb347','#ff6bd6','#46f27f'];
const S={sel:0,rec:false,drag:null};
const MX=()=>{const P=T.P;if(!P.mx)P.mx=Array.from({length:16},()=>T.mkMx());return P.mx};
const dstName=m=>m.dst[0]==='g'?(T.MXG[m.dst]||['?'])[0]:(T.DSTL[m.dst]||m.dst);
const tgtName=m=>m.dst[0]==='g'?'MIX':'INS '+T.hex(m.ins);
const srcTxt=m=>{const s=T.MXSRC[m.src];if(m.src===1)return'LFO '+T.MXSHP[m.shp]+' '+T.MXRATE[m.rate]+'p';if(m.src===3)return'HASARD '+T.MXRATE[m.rate]+'p';if(m.src===4)return'BOUCLE '+(m.bars||1)+' mes.';return s};
const mainKey=m=>m.src===0||m.src===4?'val':'amt';

const css=`
#matrice{flex:1;display:flex;flex-direction:column;min-height:0;padding:0 8px 8px;gap:6px}
#matrice[hidden]{display:none}
#matrice .mbar{display:flex;gap:5px;flex-wrap:wrap;align-items:center}
#matrice button,#matrice select{min-height:36px;padding:0 9px;border:1px solid #2f3540;border-radius:8px;background:#12151b;color:var(--ink);font:700 11px 'JetBrains Mono',monospace}
#matrice .p{background:var(--acc);color:#04140d;border-color:var(--acc)}
#matrice .rec.on{background:#ff5a5a;border-color:#ff5a5a;color:#fff}
#moled{background:#05070a;border:1px solid #1b1f27;border-radius:8px;padding:8px 10px;font:12px 'JetBrains Mono',monospace;color:#cfe;min-height:64px;line-height:1.45}
#moled b{color:#fff}#moled .bar{height:6px;background:#1a1e26;border-radius:3px;margin-top:5px;position:relative;overflow:hidden}
#moled .bar i{position:absolute;top:0;bottom:0;background:var(--acc)}
#mcv{flex:1;width:100%;min-height:0;touch-action:none;display:block}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const root=document.createElement('div');root.id='matrice';root.hidden=true;
($('#idees')||$('#micro')||$('#seq')||document.body.lastChild).after(root);
root.innerHTML='<div class="mbar"><button id="mxpl">▶ SONG</button><button id="mxcfg" class="p">RÉGLER</button><button id="mxon">ON</button><button id="mxrec" class="rec">● REC</button><button id="mxstop">STOP BOUCLES</button><span style="flex:1"></span><button id="mxhelp">?</button></div><div id="moled"></div><canvas id="mcv"></canvas>';
const cv=$('#mcv');

/* géométrie de la grille 4×4 */
function geom(){const W=cv.clientWidth,H=cv.clientHeight,cs=Math.min(W/4,H/4);return{W,H,cs,ox:(W-cs*4)/2,oy:Math.min(8,(H-cs*4)/2)}}
function cellAt(x,y){const r=cv.getBoundingClientRect(),g=geom(),cx=Math.floor((x-r.left-g.ox)/g.cs),cy=Math.floor((y-r.top-g.oy)/g.cs);return cx<0||cy<0||cx>3||cy>3?-1:cy*4+cx}
function live(k){const m=MX()[k];if(!m||!m.on)return null;const ac=T.ac;return T.mxVal(m,k,ac?ac.currentTime:0)}
function draw(){
 if(root.hidden)return;const dpr=devicePixelRatio||1,g=geom();if(cv.width!==Math.round(g.W*dpr)||cv.height!==Math.round(g.H*dpr)){cv.width=Math.round(g.W*dpr);cv.height=Math.round(g.H*dpr)}
 const x=cv.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,g.W,g.H);
 const N=15,a0=Math.PI*.75,sw=Math.PI*1.5;
 MX().forEach((m,k)=>{const cx=g.ox+(k%4+.5)*g.cs,cy=g.oy+(Math.floor(k/4)+.5)*g.cs,R=g.cs*.36,on=m.on,c=COL[m.src]||'#fff';
  x.beginPath();x.arc(cx,cy,R*.62,0,Math.PI*2);x.fillStyle=k===S.sel?'#1d2430':'#14171d';x.fill();x.lineWidth=k===S.sel?2:1;x.strokeStyle=k===S.sel?'#3df2b0':'#2a303c';x.stroke();
  const base=((m[mainKey(m)]-128)/127),lv=on?live(k):null,pos=v=>Math.round((clamp(v,-1,1)+1)/2*(N-1));
  const pb=pos(base),pl=lv==null?null:pos(lv),mid=(N-1)/2;
  for(let i=0;i<N;i++){const an=a0+sw*i/(N-1),lx=cx+Math.cos(an)*R,ly=cy+Math.sin(an)*R;let col='#262b35',rad=g.cs*.035;
   if(on){const inBase=(i>=Math.min(mid,pb)&&i<=Math.max(mid,pb));if(inBase)col=c+'55';if(pl!=null&&((i>=Math.min(mid,pl)&&i<=Math.max(mid,pl))))col=c;if(pl!=null&&i===pl){rad*=1.5}}
   x.beginPath();x.arc(lx,ly,rad,0,Math.PI*2);x.fillStyle=col;x.fill()}
  x.fillStyle=on?'#e8ecf3':'#4a505c';x.font='700 '+Math.round(g.cs*.1)+'px JetBrains Mono,monospace';x.textAlign='center';x.fillText(m.name||('E'+(k+1)),cx,cy-g.cs*.02);
  x.font=Math.round(g.cs*.075)+'px JetBrains Mono,monospace';x.fillStyle=on?c:'#3a404b';x.fillText(on?dstName(m).slice(0,9):'—',cx,cy+g.cs*.1);
  if(S.rec&&k===S.sel){x.fillStyle='#ff5a5a';x.beginPath();x.arc(cx+R*.8,cy-R*.8,g.cs*.04,0,Math.PI*2);x.fill()}
 });
 const m=MX()[S.sel],lv=live(S.sel);
 const oh=`<b>E${S.sel+1}${m.name?' · '+esc(m.name):''}</b> ${m.on?'':'<span style="color:#ff8a8a">(OFF)</span>'}<br>${esc(srcTxt(m))} → <b>${esc(tgtName(m))} ${esc(dstName(m))}</b><br>${mainKey(m)==='val'?'valeur':'profondeur'} ${(m[mainKey(m)]-128>0?'+':'')}${m[mainKey(m)]-128}${lv!=null?' · sortie '+(lv>=0?'+':'')+lv.toFixed(1):''}<div class="bar"><i style="left:${lv==null?50:Math.min(50,(lv+1)*50)}%;right:${lv==null?50:100-Math.max(50,(lv+1)*50)}%"></i></div>`;
 const ol=$('#moled');if(ol._h!==oh){ol._h=oh;ol.innerHTML=oh}
 $('#mxon').textContent=m.on?'ON':'OFF';$('#mxon').classList.toggle('p',!!m.on);$('#mxrec').classList.toggle('on',S.rec);const pl=T.isPlaying();if(S.pl!==pl){S.pl=pl;$('#mxpl').textContent=pl?'■ STOP':'▶ SONG';$('#mxpl').classList.toggle('rec',pl);$('#mxpl').classList.toggle('on',pl)}
}
let raf=0,odd=0;function loop(){if(root.hidden){raf=0;return}if(S.drag||(odd^=1))draw();raf=requestAnimationFrame(loop)}

/* boucle de mouvement : écriture pendant le geste */
function loopWrite(m,v){const ac=T.ac;if(!ac)return;const pl=T.play,t0=pl&&pl.t0!=null?pl.t0:0,pos=(ac.currentTime-t0)/(60/T.P.bpm/4),len=16*(m.bars||1);
 if(!m.loop||m.loop.length!==64)m.loop=Array(64).fill(m.val);const i=Math.floor(((pos%len)+len)%len/len*64)%64;
 if(S.li!=null&&S.li!==i){let j=S.li;while(j!==i){j=(j+1)%64;m.loop[j]=v}}m.loop[i]=v;S.li=i}

cv.addEventListener('pointerdown',e=>{const k=cellAt(e.clientX,e.clientY);if(k<0)return;e.preventDefault();try{cv.setPointerCapture(e.pointerId)}catch(_){}T.vib&&T.vib(5);
 S.sel=k;const m=MX()[k];S.drag={y:e.clientY,v:m[mainKey(m)],moved:false,t:Date.now(),k};S.li=null;
 S.lp=setTimeout(()=>{if(S.drag&&!S.drag.moved){S.drag=null;cfg()}},550);if(!raf)loop()});
cv.addEventListener('pointermove',e=>{const d=S.drag;if(!d)return;const dy=d.y-e.clientY;if(Math.abs(dy)>4)d.moved=true;if(!d.moved)return;clearTimeout(S.lp);
 const m=MX()[d.k],key=mainKey(m),nv=clamp(Math.round(d.v+dy*1.2),0,255);if(nv!==m[key]){if((nv-128)%16===0)T.vib&&T.vib(3);m[key]=nv;if(!m.on)m.on=1;if(S.rec&&m.src===4)loopWrite(m,nv);T.dirty()}});
const up=()=>{clearTimeout(S.lp);S.drag=null;S.li=null};
['pointerup','pointercancel'].forEach(ev=>cv.addEventListener(ev,up));

/* réglage d'un encodeur */
function cfg(){
 const k=S.sel,m=MX()[k],P=T.P;
 const opt=(o,c)=>o.map(([v,l])=>'<option value="'+v+'"'+(String(v)===String(c)?' selected':'')+'>'+l+'</option>').join('');
 const dsts=()=>{if(m.dst[0]==='g'||$('#mxt')&&$('#mxt').value==='g')return Object.keys(T.MXG).map(d=>[d,T.MXG[d][0]]);const I=P.inst[m.ins];return(I?T.dstList(I):['vol','pit','fin','cut','res','pan','cho','dly','rvb']).filter(d=>!/^m(amt|rate|both)$/.test(d)).map(d=>[d,T.DSTL[d]||d])};
 const html=()=>'<h2>ENCODEUR E'+(k+1)+'</h2><div class="frm">'
  +'<label>Actif <select data-m="on">'+opt([[1,'ON'],[0,'OFF']],m.on)+'</select></label>'
  +'<label>Source <select data-m="src">'+opt(T.MXSRC.map((n,i)=>[i,n]),m.src)+'</select></label>'
  +(m.src===1?'<label>Forme <select data-m="shp">'+opt(T.MXSHP.map((n,i)=>[i,n]),m.shp)+'</select></label>':'')
  +(m.src===1||m.src===3?'<label>Vitesse <select data-m="rate">'+opt(T.MXRATE.map((n,i)=>[i,n+' pas'+(n%16===0?' ('+n/16+' mes.)':'')]),m.rate)+'</select></label>':'')
  +(m.src===2?'<label>Déclenchée par <select data-m="ins">'+opt(Array.from({length:16},(_,i)=>[i,esc(T.instName(i))]),m.ins)+'</select></label><label>Decay <select data-m="dec">'+opt(Array.from({length:16},(_,i)=>[i*17,T.hex(i*17)]),m.dec-m.dec%17)+'</select></label>':'')
  +(m.src===4?'<label>Longueur <select data-m="bars">'+opt([[1,'1 mesure'],[2,'2 mesures'],[4,'4 mesures']],m.bars||1)+'</select></label>':'')
  +'<label>Cible <select id="mxt">'+opt([['i','un instrument'],['g','le mixeur']],m.dst[0]==='g'?'g':'i')+'</select></label>'
  +(m.dst[0]!=='g'?'<label>Instrument <select data-m="ins">'+opt(Array.from({length:128},(_,i)=>[i,esc(T.instName(i))]).filter(([i])=>i<32||P.inst[i]),m.ins)+'</select></label>':'')
  +'<label>Paramètre <select data-m="dst">'+opt(dsts(),m.dst)+'</select></label>'
  +'<label>Nom <input id="mxn" maxlength="8" value="'+esc(m.name||'')+'" style="width:7em;background:#11141a;color:#e8ecf3;border:1px solid #2a3040;border-radius:6px;padding:4px"></label></div>'
  +'<p class="mn">Glisser sur l\'encodeur règle '+(m.src===0?'la valeur':m.src===4?'la valeur (et l\'enregistre si ● REC est allumé)':'la profondeur (positive ou négative)')+'. Appui long = ce réglage.</p>'
  +'<div class="row"><button id="mxcp">COPIER VERS E'+(k%16+2>16?1:k+2)+'</button><button id="mxclr">EFFACER</button><button class="p" data-x>OK</button></div>';
 T.openMod(html());
 const bind=()=>{
  document.querySelectorAll('#mod [data-m]').forEach(el=>el.onchange=()=>{const f=el.dataset.m;m[f]=+el.value||(f==='dst'?el.value:0);if(f==='dst')m.dst=el.value;if(f==='ins'&&m.dst[0]!=='g'){const I=P.inst[m.ins];if(I&&!T.dstList(I).includes(m.dst))m.dst='cut'}if(f==='src'&&m.src===4&&!m.loop)m.loop=Array(64).fill(m.val);T.dirty();re()});
  const t=$('#mxt');if(t)t.onchange=()=>{m.dst=t.value==='g'?'g:dj':'cut';T.dirty();re()};
  const n=$('#mxn');if(n)n.oninput=()=>{m.name=n.value.toUpperCase().slice(0,8);T.dirty()};
  $('#mxcp').onclick=()=>{const j=(k+1)%16;MX()[j]=JSON.parse(JSON.stringify(m));T.toast('COPIÉ VERS E'+(j+1))};
  $('#mxclr').onclick=()=>{MX()[k]=T.mkMx();T.dirty();T.closeMod()};
 };
 const re=()=>{const box=document.querySelector('#mod .box')||document.querySelector('#mod > div');T.openMod(html());bind()};
 bind();
}
$('#mxcfg').onclick=cfg;
$('#mxpl').onclick=()=>{T.songToggle();T.vib&&T.vib(8)};
$('#mxon').onclick=()=>{const m=MX()[S.sel];m.on=m.on?0:1;T.dirty()};
$('#mxrec').onclick=()=>{const m=MX()[S.sel];S.rec=!S.rec;if(S.rec&&m.src!==4){m.src=4;m.on=1;m.loop=Array(64).fill(m.val);T.toast('E'+(S.sel+1)+' EN BOUCLE : TOURNE L\'ENCODEUR')}T.dirty()};
$('#mxstop').onclick=()=>{MX().forEach(m=>{if(m.src===4){m.src=0}});S.rec=false;T.dirty();T.toast('BOUCLES ARRÊTÉES')};
$('#mxhelp').onclick=help;
addEventListener('resize',()=>{if(!root.hidden)draw()});
function help(){T.openMod(`<h2>Matrice (façon E16)</h2><dl>
<dt>Les encodeurs</dt><dd>16 encodeurs. Chacun relie une SOURCE à une DESTINATION : un paramètre d'un instrument (cutoff, résonance, volume, pan, pitch, envois, timbre de Plaits…) ou du mixeur (filtre DJ, feedback du delay, retours, MOD FX). Glisser vers le haut ou le bas = tourner. Appui long ou RÉGLER = choisir source et destination.</dd>
<dt>Les LEDs</dt><dd>Le haut de l'anneau = zéro. La partie pâle = le réglage (valeur ou profondeur), la partie vive = la modulation qui sort en ce moment. Couleur : blanc manuel, bleu LFO, orange enveloppe, rose hasard, vert boucle.</dd>
<dt>Sources</dt><dd>MANUEL : l'encodeur décale le paramètre. LFO : 5 formes, calé sur le tempo (1 à 128 pas). ENVELOPPE : repart à chaque note de l'instrument choisi. HASARD : nouvelle valeur tous les N pas. BOUCLE : ● REC puis tourne l'encodeur pendant la lecture, ton geste est gardé (1, 2 ou 4 mesures) et rejoué en boucle.</dd>
<dt>Combiner</dt><dd>Plusieurs encodeurs peuvent viser le même paramètre : leurs effets s'additionnent, et s'ajoutent aux modulations de la vue MOD. Les réglages sont gardés dans le projet.</dd></dl><div class="row"><button data-x>Fermer</button></div>`)}

window.MATRICE={show:on=>{root.hidden=!on;if(on){draw();if(!raf)loop()}},help};
try{if(localStorage.getItem('tracker.mode')==='mat')T.setMode('mat')}catch(e){}
})();
