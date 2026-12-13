/* Carnet d'IDÉES : un petit clavier pour chercher, un bouton d'enregistrement qui garde la liste des notes,
   et la traduction d'une idée en phrases + chaîne du projet courant. Les idées sont gardées dans le téléphone,
   pour tous les projets. */
(function(){
'use strict';
const T=window.TRK;if(!T)return;
const $=s=>document.querySelector(s);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const esc=s=>T.esc(String(s));
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
const KEY='tracker.idees';
let IDS=[];try{IDS=JSON.parse(LS(KEY)||'[]')||[]}catch(e){IDS=[]}
const save=()=>LS(KEY,JSON.stringify(IDS.slice(0,200)));
const S={oct:+(LS('tracker.idees.oct')||4),ins:+(LS('tracker.idees.ins')||0),met:LS('tracker.idees.met')==='1',rec:null,sel:0,play:null,held:new Map(),q:4,voices:2,place:true};
const spb=()=>60/(T.P.bpm||120);

/* ---------- son ---------- */
function noteOn(n,t,vel){T.initAudio();const ac=T.ac;if(!ac)return null;t=t==null?ac.currentTime+.005:t;try{return T.mkVoice(T.getInst(S.ins),n,vel||220,t,7)}catch(e){return null}}
let metT=0,metNext=0,metBeat=0;
function click(t,acc){const ac=T.ac;const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=acc?1800:1200;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(acc?.35:.2,t+.002);g.gain.exponentialRampToValueAtTime(.0001,t+.05);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+.06)}
function metStart(t0){metStop();const ac=T.ac;if(!ac)return;metNext=t0;metBeat=0;metT=setInterval(()=>{while(metNext<ac.currentTime+.12){click(metNext,metBeat%4===0);metNext+=spb();metBeat++}},25)}
function metStop(){if(metT){clearInterval(metT);metT=0}}

/* ---------- enregistrement ---------- */
function recToggle(){
 T.initAudio();const ac=T.ac;if(!ac)return;
 if(S.rec){stopRec();return}
 S.rec={t0:null,notes:[],open:new Map()};
 if(S.met){const t0=ac.currentTime+.1+spb()*4;S.rec.t0=t0;S.rec.count=true;metStart(ac.currentTime+.1)}
 draw();
}
function stopRec(){
 const R=S.rec;S.rec=null;metStop();const ac=T.ac;
 R.open.forEach((x,id)=>{x.d=Math.max(.05,(ac.currentTime-R.t0)/spb()-x.b)});
 const notes=R.notes.filter(x=>x.b>=-.25).map(x=>({n:x.n,b:Math.max(0,+x.b.toFixed(3)),d:+Math.max(.05,x.d||.25).toFixed(3)}));
 if(notes.length){IDS.unshift({name:'IDÉE '+(IDS.length+1),date:Date.now(),bpm:T.P.bpm,ins:S.ins,notes});S.sel=0;save();T.toast('IDÉE GARDÉE : '+notes.length+' NOTES')}
 else T.toast('RIEN ENREGISTRÉ');
 draw();
}
function down(n,pid){
 const ac=T.ac||(T.initAudio(),T.ac);if(!ac)return;const v=noteOn(n);S.held.set(pid,{n,v});
 if(S.rec){const R=S.rec;if(R.t0==null)R.t0=ac.currentTime;const x={n,b:(ac.currentTime-R.t0)/spb(),d:0};R.notes.push(x);R.open.set(pid,x);updRec()}
}
function up(pid){const h=S.held.get(pid);if(!h)return;S.held.delete(pid);const ac=T.ac;if(h.v)h.v.release(ac.currentTime);
 if(S.rec){const x=S.rec.open.get(pid);if(x){x.d=Math.max(.05,(ac.currentTime-S.rec.t0)/spb()-x.b);S.rec.open.delete(pid)}}}
function updRec(){const el=$('#idrec');if(el&&S.rec)el.textContent='● '+S.rec.notes.length+' notes'}

/* ---------- lecture d'une idée ---------- */
function playIdea(I){stopIdea();T.initAudio();const ac=T.ac;if(!ac||!I)return;const k=60/(I.bpm||T.P.bpm||120),t0=ac.currentTime+.08,vs=[];const ins=S.ins;
 const sv=S.ins;S.ins=I.ins==null?ins:I.ins;I.notes.forEach(x=>{const v=noteOn(x.n,t0+x.b*k,200);if(v){v.release(t0+(x.b+x.d)*k);vs.push(v)}});S.ins=sv;
 const end=Math.max(...I.notes.map(x=>x.b+x.d))*k;S.play={vs,t0,k,end,timer:setTimeout(()=>{S.play=null;draw()},end*1000+300)};draw();anim()}
function stopIdea(){if(!S.play)return;const ac=T.ac;S.play.vs.forEach(v=>{try{v.release(ac.currentTime,true)}catch(e){}});clearTimeout(S.play.timer);S.play=null;draw()}
function anim(){if(!S.play||root.hidden)return;const el=$('#idhead');if(el){const x=(T.ac.currentTime-S.play.t0)/S.play.k;el.setAttribute('x1',x*24);el.setAttribute('x2',x*24)}requestAnimationFrame(anim)}

/* ---------- traduction en phrases ---------- */
function phraseFree(P,id){const ph=P.phrases[id];if(ph&&ph.some(s=>s.n!=null||s.i!=null||s.f.some(v=>v)))return false;for(const c of P.chains)if(c&&c.some(r=>r.p===id))return false;return true}
function chainFree(P,id){const c=P.chains[id];if(c&&c.some(r=>r.p!=null))return false;for(const row of P.song)if(row.includes(id))return false;return true}
function toPhrases(I,opt){
 const P=T.P,q=opt.q,ins=opt.ins,maxV=opt.voices;
 const ev=I.notes.map(x=>({n:clamp(Math.round(x.n),0,119),s:Math.round(x.b*4/ (16/q) ),ds:Math.max(1,Math.round(x.d*4/(16/q)))})).sort((a,b)=>a.s-b.s||b.n-a.n);
 const stepMul=16/q; /* 1 pas du tracker = 1/16 de mesure ; q=16 → 1 pas, q=8 → 2 pas */
 const voices=[];let dropped=0;
 for(const e of ev){let v=voices.find(V=>V.end<=e.s&&!V.ev.some(x=>x.s===e.s));if(!v&&voices.length<maxV){v={ev:[],end:0};voices.push(v)}
  if(!v){v=voices.find(V=>!V.ev.some(x=>x.s===e.s));if(!v){dropped++;continue}}
  v.ev.push(e);v.end=e.s+e.ds}
 const res=[];
 for(const V of voices){
  const steps=new Map();V.ev.forEach((e,i)=>{steps.set(e.s*stepMul,e.n);const nx=V.ev[i+1],off=e.s+e.ds;if((!nx||nx.s>off)&&opt.off)if(!steps.has(off*stepMul))steps.set(off*stepMul,-1)});
  const L=Math.max(...[...steps.keys()])+1,np=Math.min(16,Math.ceil(L/16));
  const ids=[];for(let id=0;id<255&&ids.length<np;id++)if(phraseFree(P,id)&&!res.some(r=>r.ids.includes(id)))ids.push(id);
  if(ids.length<np)return{err:'PLUS ASSEZ DE PHRASES LIBRES'};
  ids.forEach((id,k)=>{const ph=T.mkPhrase();for(let r=0;r<16;r++){const n=steps.get(k*16+r);if(n!=null){ph[r].n=n;if(n>=0)ph[r].i=ins}}P.phrases[id]=ph});
  let cid=-1;for(let id=0;id<255;id++)if(chainFree(P,id)&&!res.some(r=>r.cid===id)){cid=id;break}
  if(cid<0)return{err:'PLUS DE CHAÎNE LIBRE'};
  const ch=T.mkChain();ids.forEach((id,k)=>{ch[k].p=id});P.chains[cid]=ch;res.push({cid,ids});
 }
 let row=-1;
 if(opt.place&&res.length){const t0=opt.track;for(let r=0;r<256;r++){let ok=true;for(let k=0;k<res.length;k++){const tk=t0+k;if(tk>7||P.song[r][tk]!=null){ok=false;break}}if(ok){row=r;break}}
  if(row>=0)res.forEach((x,k)=>{P.song[row][opt.track+k]=x.cid})}
 T.dirty();return{res,row,dropped};
}
function convertModal(){
 const I=IDS[S.sel];if(!I)return;const sel=(id,opts,cur)=>'<select id="'+id+'">'+opts.map(([v,l])=>'<option value="'+v+'"'+(String(v)===String(cur)?' selected':'')+'>'+l+'</option>').join('')+'</select>';
 T.openMod('<h2>'+esc(I.name)+' → phrases</h2><p>Les notes sont calées sur la grille, réparties en voix (une voix = une piste), puis écrites dans des phrases et une chaîne libres du projet ouvert.</p><div class="frm">'
  +'<label>Grille '+sel('cvq',[[16,'1/16 (1 pas)'],[8,'1/8 (2 pas)']],S.q===4?16:8)+'</label>'
  +'<label>Voix max '+sel('cvv',[[1,'1 (mélodie)'],[2,'2'],[3,'3'],[4,'4 (accords)']],S.voices)+'</label>'
  +'<label>Instrument '+sel('cvi',Array.from({length:16},(_,i)=>[i,esc(T.instName(i))]),I.ins==null?S.ins:I.ins)+'</label>'
  +'<label>Notes OFF '+sel('cvo',[[1,'oui (durées respectées)'],[0,'non']],1)+'</label>'
  +'<label>Placer dans SONG '+sel('cvp',[[1,'oui, première ligne libre'],[0,'non, juste créer']],S.place?1:0)+'</label>'
  +'<label>À partir de la piste '+sel('cvt',[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8]],T.track||0)+'</label></div>'
  +'<div class="row"><button class="p" id="cvgo">Créer</button><button data-x>Annuler</button></div>');
 $('#cvgo').onclick=()=>{const q=+$('#cvq').value;S.q=q===16?4:8;S.voices=+$('#cvv').value;S.place=$('#cvp').value==='1';
  const r=toPhrases(I,{q,voices:S.voices,ins:+$('#cvi').value,off:$('#cvo').value==='1',place:S.place,track:+$('#cvt').value});
  if(r.err){T.toast(r.err);return}
  const txt=r.res.map((x,k)=>'voix '+(k+1)+' : chaîne '+T.hex(x.cid)+' (phrases '+x.ids.map(T.hex).join(' ')+')').join('<br>');
  T.openMod('<h2>C\'est dans le projet</h2><p>'+txt+'</p><p>'+(r.row>=0?'Placé dans SONG, ligne '+T.hex(r.row)+'.':S.place?'Pas de ligne libre dans SONG : place les chaînes à la main.':'')+(r.dropped?' '+r.dropped+' note(s) ignorée(s) (trop de notes en même temps).':'')+'</p><div class="row"><button class="p" id="cvopen">Ouvrir la chaîne</button><button data-x>Rester ici</button></div>');
  $('#cvopen').onclick=()=>{T.closeMod();T.openChain(r.res[0].cid)}};
}

/* ---------- interface ---------- */
const css=`
#idees{flex:1;display:flex;flex-direction:column;min-height:0;padding:0 8px 8px;gap:6px}
#idees[hidden]{display:none}
#idees .ibar{display:flex;gap:5px;align-items:center;flex-wrap:wrap}
#idees button,#idees select{min-height:36px;padding:0 9px;border:1px solid #2f3540;border-radius:8px;background:#12151b;color:var(--ink);font:700 11px 'JetBrains Mono',monospace}
#idees .p{background:var(--acc);color:#04140d;border-color:var(--acc)}
#idees .recb{background:#2a1214;border-color:#ff5a5a;color:#ff8a8a}#idees .recb.on{background:#ff5a5a;color:#fff}
#idees .sp{flex:1}
#idlist{flex:1;overflow:auto;background:var(--scr);border:1px solid #1b1f27;border-radius:8px;padding:6px;-webkit-overflow-scrolling:touch}
.idc{border:1px solid #232833;border-radius:8px;padding:6px 8px;margin-bottom:6px;color:var(--ink);font-size:12.5px}
.idc.on{border-color:var(--acc)}
.idc .t{display:flex;justify-content:space-between;gap:6px;align-items:center}
.idc .t b{color:#fff}.idc small{color:#8a91a0}
.idc .row2{display:flex;gap:5px;flex-wrap:wrap;margin-top:6px}
.idc svg{display:block;width:100%;height:70px;margin-top:5px;background:#0b0d11;border-radius:5px}
#idkb{position:relative;height:150px;touch-action:none;user-select:none;flex:none}
#idkb .w,#idkb .b{position:absolute;border-radius:0 0 7px 7px;box-shadow:inset 0 -4px 0 rgba(0,0,0,.35)}
#idkb .w{top:0;height:100%;background:#dfe4ec;border:1px solid #8a919c}
#idkb .b{top:0;height:60%;background:#1a1d24;border:1px solid #000;z-index:2}
#idkb .w.dn{background:var(--acc)}#idkb .b.dn{background:#1d6b4f}
#idkb .w span{position:absolute;bottom:5px;left:0;right:0;text-align:center;font:700 10px 'JetBrains Mono',monospace;color:#4a505c}
#idkb .w.sc{background:#eef8f3}#idkb .w.sc span{color:#1d6b4f}
.idempty{color:#8a91a0;font-size:13px;line-height:1.5;padding:6px}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const root=document.createElement('div');root.id='idees';root.hidden=true;
($('#micro')||$('#orca')||$('#seq')||document.body.lastChild).after(root);
root.innerHTML='<div class="ibar"><button id="idrecb" class="recb">● REC</button><span id="idrec"></span><span class="sp"></span><button id="idmet">MÉTRO</button><button id="idins"></button><button id="ido-">OCT −</button><button id="ido+">OCT +</button><button id="idhelp">?</button></div><div id="idlist"></div><div id="idkb"></div>';

function inScale(n){const P=T.P,S0=P.scales&&P.scales[P.scale||0];if(!S0||(S0.n===24))return false;if(S0.en.every(x=>x))return false;return!!S0.en[((n-(P.key||0))%12+12)%12]}
function drawKB(){
 const kb=$('#idkb'),W=kb.clientWidth||360,oct=W>600?3:2,nw=oct*7+1,ww=W/nw,base=S.oct*12;let h='';const WH=[0,2,4,5,7,9,11],BL=[[1,0],[3,1],[6,3],[8,4],[10,5]];
 for(let o=0;o<oct;o++){WH.forEach((s,i)=>{const n=base+o*12+s,x=(o*7+i)*ww;h+=`<div class="w${inScale(n)?' sc':''}" data-n="${n}" style="left:${x}px;width:${ww-1}px">${s===0?'<span>'+esc(T.noteStr(n))+'</span>':''}</div>`});
  BL.forEach(([s,i])=>{const n=base+o*12+s,x=(o*7+i+1)*ww-ww*.3;h+=`<div class="b" data-n="${n}" style="left:${x}px;width:${ww*.6}px"></div>`})}
 const n=base+oct*12;h+=`<div class="w${inScale(n)?' sc':''}" data-n="${n}" style="left:${oct*7*ww}px;width:${ww-1}px"><span>${esc(T.noteStr(n))}</span></div>`;
 kb.innerHTML=h;
}
function roll(I,on){
 const ns=I.notes;if(!ns.length)return'';const lo=Math.min(...ns.map(x=>x.n)),hi=Math.max(...ns.map(x=>x.n)),L=Math.max(4,Math.ceil(Math.max(...ns.map(x=>x.b+x.d)))),H=70,rg=Math.max(6,hi-lo+1),rh=H/rg;
 let s=`<svg viewBox="0 0 ${L*24} ${H}" preserveAspectRatio="none">`;for(let b=0;b<=L;b++)s+=`<line x1="${b*24}" y1="0" x2="${b*24}" y2="${H}" stroke="${b%4?'#1a1e26':'#2a303c'}"/>`;
 ns.forEach(x=>{s+=`<rect x="${x.b*24}" y="${(hi-x.n)*rh+(H-(hi-lo+1)*rh)/2}" width="${Math.max(2,x.d*24)}" height="${Math.max(2,rh-1)}" rx="1.5" fill="#3df2b0"/>`});
 if(on)s+=`<line id="idhead" x1="0" y1="0" x2="0" y2="${H}" stroke="#fff" stroke-width="2"/>`;
 return s+'</svg>';
}
function draw(){
 if(root.hidden)return;
 $('#idrecb').classList.toggle('on',!!S.rec);$('#idrecb').textContent=S.rec?'■ STOP':'● REC';$('#idrec').textContent=S.rec?(S.rec.count&&T.ac&&T.ac.currentTime<S.rec.t0?'décompte…':'● '+S.rec.notes.length+' notes'):'';
 $('#idmet').classList.toggle('p',S.met);$('#idins').textContent='INS '+T.hex(S.ins);
 const L=$('#idlist');
 if(!IDS.length)L.innerHTML='<div class="idempty"><b>Carnet d\'idées</b><br>Joue sur le clavier pour chercher. Appuie sur <b>● REC</b> : l\'enregistrement démarre à ta première note (ou après une mesure de décompte si MÉTRO est allumé). <b>■ STOP</b> garde l\'idée ici. Ensuite <b>→ PHRASES</b> l\'écrit dans le projet.</div>';
 else L.innerHTML=IDS.map((I,i)=>{const on=i===S.sel,dur=Math.max(...I.notes.map(x=>x.b+x.d));return`<div class="idc ${on?'on':''}" data-i="${i}"><div class="t"><span><b>${esc(I.name)}</b> <small>${I.notes.length} notes · ${(dur/4).toFixed(1)} mes. · ${I.bpm} BPM · INS ${T.hex(I.ins||0)}</small></span></div>${on?roll(I,!!S.play)+`<div class="row2"><button data-a="play">${S.play?'■ STOP':'▶ ÉCOUTER'}</button><button class="p" data-a="conv">→ PHRASES</button><button data-a="ren">NOM</button><button data-a="dup">DUPLIQUER</button><button data-a="del">SUPPR.</button></div>`:''}</div>`}).join('');
}
root.addEventListener('click',e=>{
 const b=e.target.closest('button');const card=e.target.closest('.idc');
 if(card&&!b){const i=+card.dataset.i;if(i!==S.sel){stopIdea();S.sel=i;draw()}return}
 if(!b)return;T.vib&&T.vib(5);const a=b.dataset.a,I=IDS[S.sel];
 if(b.id==='idrecb')recToggle();
 else if(b.id==='idmet'){S.met=!S.met;LS('tracker.idees.met',S.met?'1':'0');draw()}
 else if(b.id==='ido-'||b.id==='ido+'){S.oct=clamp(S.oct+(b.id==='ido+'?1:-1),0,8);LS('tracker.idees.oct',S.oct);drawKB()}
 else if(b.id==='idins'){T.openMod('<h2>Instrument du clavier</h2><div class="row">'+Array.from({length:16},(_,i)=>'<button data-ii="'+i+'">'+esc(T.instName(i))+'</button>').join('')+'</div><div class="row"><button data-x>OK</button></div>');document.querySelectorAll('[data-ii]').forEach(x=>x.onclick=()=>{S.ins=+x.dataset.ii;LS('tracker.idees.ins',S.ins);T.closeMod();draw()})}
 else if(b.id==='idhelp')help();
 else if(a==='play'){S.play?stopIdea():playIdea(I)}
 else if(a==='conv')convertModal();
 else if(a==='ren'){const n=prompt('Nom de l\'idée',I.name);if(n&&n.trim()){I.name=n.trim().slice(0,30);save();draw()}}
 else if(a==='dup'){IDS.splice(S.sel,0,JSON.parse(JSON.stringify(Object.assign({},I,{name:I.name+' bis'}))));save();draw()}
 else if(a==='del'){if(confirm('Supprimer « '+I.name+' » ?')){IDS.splice(S.sel,1);S.sel=0;save();draw()}}
});
const kb=$('#idkb');
const keyAt=(x,y)=>{const el=document.elementFromPoint(x,y);return el&&el.closest&&el.closest('#idkb [data-n]')};
kb.addEventListener('pointerdown',e=>{const k=keyAt(e.clientX,e.clientY);if(!k)return;e.preventDefault();try{kb.setPointerCapture(e.pointerId)}catch(_){}T.vib&&T.vib(4);k.classList.add('dn');down(+k.dataset.n,e.pointerId);S.held.get(e.pointerId).k=k});
kb.addEventListener('pointermove',e=>{const h=S.held.get(e.pointerId);if(!h)return;const k=keyAt(e.clientX,e.clientY);if(!k||k===h.k)return;h.k.classList.remove('dn');up(e.pointerId);k.classList.add('dn');down(+k.dataset.n,e.pointerId);S.held.get(e.pointerId).k=k});
const upH=e=>{const h=S.held.get(e.pointerId);if(!h)return;h.k&&h.k.classList.remove('dn');up(e.pointerId)};
['pointerup','pointercancel'].forEach(ev=>kb.addEventListener(ev,upH));
addEventListener('resize',()=>{if(!root.hidden)drawKB()});
setInterval(()=>{if(S.rec&&S.rec.count&&!root.hidden)draw()},250);
function help(){T.openMod(`<h2>Carnet d'idées</h2><dl>
<dt>Chercher</dt><dd>Le clavier joue l'instrument choisi (INS). Les touches claires en vert sont dans la gamme par défaut du projet. Glisse le doigt pour enchaîner les notes, plusieurs doigts pour les accords.</dd>
<dt>Garder</dt><dd>● REC démarre l'enregistrement à ta première note, ou après une mesure de décompte si MÉTRO est allumé (le métronome suit le tempo du projet). ■ STOP range l'idée dans la liste : notes, durées et tempo.</dd>
<dt>Réutiliser</dt><dd>▶ ÉCOUTER rejoue l'idée. → PHRASES la cale sur la grille (1/16 ou 1/8), la répartit en voix (une voix par piste), l'écrit dans des phrases et une chaîne libres, et peut la placer dans SONG. Rien n'est écrasé : seules des phrases et chaînes vides sont utilisées.</dd>
<dt>Où sont les idées ?</dt><dd>Dans le téléphone, pour tous les projets : tu peux chercher une idée dans un projet et la convertir dans un autre.</dd></dl><div class="row"><button data-x>Fermer</button></div>`)}

window.IDEE={show:on=>{root.hidden=!on;if(!on){stopIdea();if(S.rec)stopRec();metStop()}else{drawKB();draw()}},draw,help};
try{if(LS('tracker.mode')==='idee')T.setMode('idee')}catch(e){}
})();
