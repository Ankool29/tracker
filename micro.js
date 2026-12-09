/* Atelier MICRO : découvrir la microtonalité en écoutant, construire une gamme à 12 degrés
   (décalages en cents) et l'envoyer dans la vue SCALE du tracker. */
(function(){
'use strict';
const T=window.TRK;if(!T)return;
const $=s=>document.querySelector(s);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const esc=s=>T.esc(String(s));
const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
const c2r=c=>Math.pow(2,c/1200),r2c=r=>1200*Math.log2(r);
const sgn=v=>(v>0?'+':v<0?'−':'±')+Math.abs(Math.round(v));

/* ---------- rapports simples (pour nommer les intervalles) ---------- */
const RAT=[];(()=>{const seen={};for(let q=1;q<=32;q++)for(let p=q;p<2*q;p++){let a=p,b=q;const g=(x,y)=>y?g(y,x%y):x,d=g(a,b);a/=d;b/=d;const k=a+'/'+b;if(seen[k]||a+b>32)continue;seen[k]=1;RAT.push({p:a,q:b,c:r2c(a/b),w:a+b})}[[256,243],[32,27],[81,64],[729,512],[128,81],[27,16],[243,128],[45,32],[64,45]].forEach(([a,b])=>RAT.push({p:a,q:b,c:r2c(a/b),w:60}))})();
function nearRatio(c,tol){c=((c%1200)+1200)%1200;let best=null;for(const r of RAT){const e=c-r.c;if(Math.abs(e)<=tol&&(!best||r.w<best.w||(r.w===best.w&&Math.abs(e)<Math.abs(best.e))))best={p:r.p,q:r.q,e,w:r.w}}if(!best&&c>1200-tol)best={p:2,q:1,e:c-1200,w:3};return best}
const NAMES={'81/64':'tierce pythagoricienne','27/16':'sixte pythagoricienne','32/27':'tierce mineure pythagoricienne','256/243':'limma','243/128':'sensible pythagoricienne','128/81':'sixte mineure pythagoricienne','729/512':'triton pythagoricien','64/45':'triton juste','1/1':'unisson','16/15':'demi-ton juste','9/8':'ton','8/7':'seconde septimale','7/6':'tierce mineure septimale','6/5':'tierce mineure pure','11/9':'tierce neutre','5/4':'tierce majeure pure','9/7':'tierce majeure septimale','4/3':'quarte pure','11/8':'quarte undécimale (quart de ton)','7/5':'triton septimal','45/32':'triton juste','3/2':'quinte pure','8/5':'sixte mineure pure','13/8':'sixte néo-médiane','5/3':'sixte majeure pure','7/4':'septième harmonique','16/9':'septième mineure pythagoricienne','9/5':'septième mineure juste','15/8':'septième majeure pure','2/1':'octave'};

/* ---------- gammes de départ (cents depuis la tonique) ---------- */
const R=(...l)=>l.map(x=>typeof x==='string'?r2c(eval(x)):x);
const PRE=[
 ['12-TET (piano)',[0,100,200,300,400,500,600,700,800,900,1000,1100],'Le tempérament égal : 12 demi-tons identiques de 100 cents. Tout est un peu faux, mais toutes les tonalités se valent.'],
 ['JUSTE (12 notes)',R('1','16/15','9/8','6/5','5/4','4/3','45/32','3/2','8/5','5/3','9/5','15/8'),'Intonation juste : chaque note est un rapport de petits nombres (2, 3, 5). Accords très calmes, mais seulement dans la tonalité de départ.'],
 ['JUSTE MAJEUR',R('1','9/8','5/4','4/3','3/2','5/3','15/8'),'La gamme majeure de Zarlino : tierces et sixtes pures, nettement plus basses qu\'au piano.'],
 ['PYTHAGORE',R('1','256/243','9/8','32/27','81/64','4/3','729/512','3/2','128/81','27/16','16/9','243/128'),'Tout construit avec des quintes pures (3/2). Quintes parfaites, tierces brillantes et tendues.'],
 ['MÉSOTONIQUE 1/4',[0,76,193.2,310.3,386.3,503.4,579.5,696.6,772.6,889.7,1006.8,1082.9],'Renaissance : on sacrifie un peu les quintes pour avoir des tierces majeures pures. Magnifique en do, terrible loin du do.'],
 ['WERCKMEISTER III',[0,90.2,192.2,294.1,390.2,498,588.3,696.1,792.2,888.3,996.1,1092.2],'Tempérament « bien tempéré » baroque : toutes les tonalités jouables, chacune avec sa couleur.'],
 ['HARMONIQUES 8-15',R('8/8','9/8','10/8','11/8','12/8','13/8','14/8','15/8'),'Les harmoniques 8 à 15 d\'une seule note : la gamme « naturelle » cachée dans chaque son.'],
 ['MAQAM RAST',[0,200,350,500,700,900,1050],'Musique arabe : la tierce et la septième sont à mi-chemin (quart de ton), ni majeures ni mineures.'],
 ['MAQAM BAYATI',[0,150,300,500,700,800,1000],'Musique arabe : la deuxième note est un « trois-quarts de ton » au-dessus de la tonique.'],
 ['SLENDRO',[0,240,480,720,960],'Gamelan javanais : 5 notes presque équidistantes, aucune ne tombe sur le piano.'],
 ['PELOG',[0,120,270,540,670,785,950],'Gamelan : 7 notes inégales, accord variable d\'un orchestre à l\'autre (ici une moyenne).']
];
function fromCents(name,list){const en=Array(12).fill(0),off=Array(12).fill(0);list.forEach(c=>{c=((c%1200)+1200)%1200;const d=Math.round(c/100)%12;if(en[d])return;en[d]=1;off[d]=Math.round(c-100*Math.round(c/100))});return{name,en,off}}

/* ---------- état ---------- */
const S={tab:LS('tracker.micro.tab')||'lec',lesson:0,timbre:+(LS('tracker.micro.tim')||1),ins:0,key:0,oct:0,cmp:false,drone:null,lab:fromCents('MA GAMME',PRE[2][1]),slot:1,sel:0,kbm:LS('tracker.micro.kbm')||'hex',edo:+(LS('tracker.micro.edo')||0),hrows:+(LS('tracker.micro.hr')||7),lay:LS('tracker.micro.lay')||'bos'};
/* ---------- clavier hexagonal isomorphe (disposition Wicki-Hayden) ----------
   → = un ton, ↗ = une quinte, ↖ = une quarte : un même accord a la même forme partout, quel que soit le tempérament. */
const EDOS=[0,12,17,19,22,24,31,41,53];
const edoStep=(N,r)=>Math.round(N*Math.log2(r));
function hexMap(){const N=S.edo||12;const tone=edoStep(N,9/8),fourth=edoStep(N,4/3),fifth=edoStep(N,3/2),d=fourth-2*tone;return S.lay==='wh'?{N,tone,fifth,fourth,ur:fifth,ul:fourth}:{N,tone,fifth,fourth,ur:d,ul:d-tone}}
function hexCents(st){ /* cents depuis la tonique, et si le degré est actif */
 if(!S.edo){const d=((st%12)+12)%12,o=Math.floor(st/12);return{c:1200*o+100*d+S.lab.off[d],on:!!S.lab.en[d],lab:NN[(d+S.key)%12],sub:S.lab.off[d]?sgn(S.lab.off[d]):'',deg:d}}
 const N=S.edo,d=((st%N)+N)%N,o=Math.floor(st/N),c=d*1200/N,near=Math.round(c/100),e=c-near*100;return{c:1200*o+c,on:true,lab:Math.abs(e)<1?NN[(near+S.key)%12]:String(d),sub:Math.abs(e)<1?'':(NN[(near+S.key)%12]+sgn(e)),deg:d}}
function hexSVG(){
 const W=Math.max(280,(body.clientWidth||360)-26),rows=S.hrows,cols=Math.max(5,Math.round(rows*1.15)),R=W/((cols+.5)*Math.sqrt(3)),H=R*(1.5*(rows-1)+2),M=hexMap();
 let out=`<svg id="mhex" viewBox="0 0 ${W} ${H}" style="width:100%;touch-action:none;display:block;user-select:none">`;
 for(let row=0;row<rows;row++){const r=rows-1-row,shift=(row%2)?R*Math.sqrt(3)/2:0;
  for(let col=0;col<cols;col++){const q=col-Math.floor(r/2)-(r%2?0:0);
   const st=q*M.tone+r*M.ur-Math.floor((rows-1)/2)*M.ur+(S.lay==='wh'?Math.floor((rows-1)/4)*M.tone:0),k=hexCents(st),cx=R*Math.sqrt(3)*(col+.5)+((rows-1-row)%2?R*Math.sqrt(3)/2:0),cy=R+row*1.5*R;
   const pts=[0,1,2,3,4,5].map(i=>{const a=Math.PI/180*(60*i-30);return(cx+R*.95*Math.cos(a)).toFixed(1)+','+(cy+R*.95*Math.sin(a)).toFixed(1)}).join(' ');
   const tonic=k.deg===0,fill=!k.on?'#101216':tonic?'#1d6b4f':'#1d2129';
   out+=`<g data-h="${st}"><polygon points="${pts}" fill="${fill}" stroke="${tonic?'#3df2b0':'#2f3540'}" stroke-width="1.5"/><text x="${cx}" y="${cy+(k.sub?-1:4)}" text-anchor="middle" font-size="${R*.42}" font-weight="700" fill="${k.on?'#e8ecf3':'#3a404b'}" pointer-events="none">${k.lab}</text>${k.sub?`<text x="${cx}" y="${cy+R*.42}" text-anchor="middle" font-size="${R*.3}" fill="${k.on?'#ffcf5c':'#3a404b'}" pointer-events="none">${k.sub}</text>`:''}</g>`}}
 return out+'</svg>';
}
const hexF=st=>base()*c2r(hexCents(st).c);
/* écrit la touche dans la phrase courante du tracker (12 ou 24 notes par octave) */
function recNote(st){const t0=Math.round(tNote(base())),n=t0+(S.edo===24?st/2:st);const r=T.writeNote(n);S.last=T.noteStr(n);const el=$('#mrecinfo');if(el){const f=T.phraseInfo();el.innerHTML=`Phrase <b>${T.hex(f.id)}</b>, ligne <b>${T.hex(f.r)}</b> · dernière note <b>${esc(S.last)}</b>. Chaque touche écrit sa note et descend d'une ligne.`}}

/* ---------- son ---------- */
let out=null,waves={};
function ctx(){T.initAudio();const ac=T.ac;if(!ac)return null;if(!out){out=ac.createGain();out.gain.value=.22;const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=6000;out.connect(f);f.connect(ac.destination)}return ac}
function wave(ac,k){if(waves[k])return waves[k];const n=16,re=new Float32Array(n),im=new Float32Array(n);for(let i=1;i<n;i++)im[i]=k==='org'?(i<=6?1/i:0):k==='saw'?1/i:0;return waves[k]=ac.createPeriodicWave(re,im)}
const TIM=['SINUS','SCIE','ORGUE','INS'];
const tNote=f=>57+12*Math.log2(f/440);
/* joue une note ; renvoie une fonction d'arrêt */
function tone(f,t0,dur,g){
 const ac=ctx();if(!ac)return()=>{};t0=t0==null?ac.currentTime+.01:t0;g=g==null?1:g;
 if(S.timbre===3){let v=null;try{v=T.mkVoice(T.getInst(S.ins),tNote(f),Math.round(clamp(g,0,1)*255),t0,7)}catch(e){}if(v&&dur!=null)v.release(t0+dur);return(t)=>{if(v)v.release(t==null?ac.currentTime:t)}}
 const o=ac.createOscillator(),a=ac.createGain();o.setPeriodicWave(wave(ac,['sin','saw','org'][S.timbre]||'sin'));o.frequency.value=f;
 a.gain.setValueAtTime(0,t0);a.gain.linearRampToValueAtTime(.5*g,t0+.03);o.connect(a);a.connect(out);o.start(t0);
 const stop=t=>{t=t==null?ac.currentTime:Math.max(t,t0+.04);try{a.gain.cancelScheduledValues(t);a.gain.setValueAtTime(a.gain.value,t);a.gain.linearRampToValueAtTime(0,t+.15);o.stop(t+.2)}catch(e){}};
 if(dur!=null)stop(t0+dur);return stop;
}
const chord=(fs,dur,g)=>{const ac=ctx();if(!ac)return;const t=ac.currentTime+.02;fs.forEach(f=>tone(f,t,dur,(g||1)/Math.sqrt(fs.length)))};
const seq=(fs,step,dur)=>{const ac=ctx();if(!ac)return;const t=ac.currentTime+.03;fs.forEach((f,i)=>{if(f)tone(f,t+i*step,dur||step*.9)})};
const base=()=>261.63*Math.pow(2,(S.key+12*S.oct)/12)/2; /* tonique autour de C-3 / C-4 */
function droneToggle(f){if(S.drone){S.drone();S.drone=null;draw();return}S.drone=tone(f||base()/2,null,null,.7);draw()}
function stopAll(){if(S.drone){S.drone();S.drone=null}}

/* ---------- gamme du labo ---------- */
const labCents=()=>{const L=S.lab,r=[];for(let d=0;d<12;d++)if(L.en[d])r.push(100*d+L.off[d]);return r};
const degF=(d,et)=>base()*c2r(100*d+(et?0:S.lab.off[d]));

/* ---------- leçons ---------- */
let beat=3,hunt=0,cent=50;
const LES=[
 {t:'1. Le cent',h:()=>`<p>Un <b>demi-ton</b> (une touche de piano à la suivante) vaut <b>100 cents</b>. Une octave = 1200 cents. Le cent est la règle graduée de la microtonalité : « micro » veut dire « plus petit qu'un demi-ton ».</p>
<p>Écoute un écart de <b id="mvcent">${cent} cents</b> au-dessus de la note de base :</p>
<input type="range" min="0" max="100" value="${cent}" data-r="cent"><div class="mrow"><button data-a="cent1">L'une après l'autre</button><button data-a="cent2">Ensemble</button></div>
<p class="mn">Autour de 5 à 10 cents, la plupart des gens n'entendent plus la différence l'une après l'autre… mais ensemble, on l'entend tout de suite : c'est la leçon suivante.</p>`},
 {t:'2. Les battements',h:()=>`<p>Deux notes presque pareilles « se battent » : le volume ondule. Le nombre d'ondulations par seconde = la différence de fréquence.</p>
<p>440 Hz contre <b id="mvbeat">${440+beat} Hz → ${beat} battement(s) par seconde</b>.</p>
<input type="range" min="0" max="12" step="0.5" value="${beat}" data-r="beat"><div class="mrow"><button data-a="beat">Écouter 4 s</button></div>
<p class="mn">C'est ce que les accordeurs écoutent. Un intervalle « juste » est un intervalle <b>sans battement</b> : c'est le fil rouge de tout l'atelier. Le timbre SCIE (en haut) rend les battements plus audibles.</p>`},
 {t:'3. La quinte pure',h:()=>`<p>Une quinte <b>pure</b> = fréquences dans le rapport <b>3/2</b> (702 cents). Le piano la joue à 700 cents : 2 cents trop basse, quasi inaudible.</p>
<div class="mrow"><button data-a="q5p">Quinte pure 3/2</button><button data-a="q5e">Quinte du piano</button></div>
<p>Cherche la quinte sans battement : décalage <b id="mvhunt">${sgn(hunt)} cents</b> par rapport au piano.</p>
<input type="range" min="-30" max="30" value="${hunt}" data-r="hunt"><div class="mrow"><button data-a="hunt">Écouter</button></div>
<p class="mn">Indice : le calme arrive vers +2. À −20 ou +20, ça « tourne » nettement.</p>`},
 {t:'4. La tierce, le vrai problème',h:()=>`<p>La tierce majeure pure = <b>5/4</b> = 386 cents. Le piano la joue à 400 : <b>14 cents trop haute</b>. Là, ça s'entend : l'accord majeur du piano « frétille ».</p>
<div class="mrow"><button data-a="m3p">Accord majeur pur (4:5:6)</button><button data-a="m3e">Accord majeur du piano</button></div>
<p class="mn">Toute l'histoire des tempéraments (mésotonique, Werckmeister, égal) est une négociation entre des quintes pures et des tierces pures : on ne peut pas avoir les deux dans toutes les tonalités avec 12 notes.</p>`},
 {t:'5. Les harmoniques',h:()=>`<p>Chaque son de hauteur nette contient une série de fréquences : 1×, 2×, 3×, 4×… la fréquence de base. Les intervalles « purs » viennent de là. Touche une harmonique :</p>
<div class="mgr">${Array.from({length:16},(_,i)=>{const n=i+1,c=r2c(n)%1200,d=Math.round(c/100)%12,e=c-100*Math.round(c/100);return`<button data-a="h${n}"><b>${n}</b><small>${NN[d]} ${n>1?sgn(e)+'c':''}</small></button>`}).join('')}</div>
<div class="mrow"><button data-a="h4567">Accord 4:5:6:7</button><button data-a="hseq">Monter 8 → 16</button></div>
<p class="mn">Les harmoniques 7, 11 et 13 tombent <b>entre</b> les touches du piano (−31, −49, +41 cents) : ce sont des notes que le piano ne peut pas jouer. La 7ᵉ donne une septième très douce, typique du blues et du barbershop.</p>`},
 {t:'6. Quarts de ton',h:()=>`<p>Un quart de ton = <b>50 cents</b>. Dans le maqam <b>Rast</b> (musique arabe), la 3ᵉ et la 7ᵉ sont à mi-chemin entre majeur et mineur. On l'écrit avec un « demi-bémol » ou en cents.</p>
<div class="mrow"><button data-a="rast">Rast</button><button data-a="rastE">Rast « au piano » (tierce majeure)</button><button data-a="bay">Bayati</button></div>
<p class="mn">Dans la vue SCALE du tracker : active E et B, et mets-les à −0.50. C'est exactement ce que fait « Envoyer » ci-dessous.</p>
<div class="mrow"><button data-a="load7" class="p">Ouvrir Rast dans le LABO</button></div>`},
 {t:'7. D\'autres mondes',h:()=>`<p>Toutes les cultures ne partagent pas l'octave en 12. Écoute quelques gammes (montée puis descente) :</p>
<div class="mgr g2">${PRE.slice(1).map((p,i)=>`<button data-a="pre${i+1}"><b>${esc(p[0])}</b></button>`).join('')}</div>
<p class="mn">Le LABO te montre chacune sur le cercle de l'octave, note par note, avec les rapports simples qu'elle approche.</p>`},
 {t:'8. Composer avec',h:()=>`<p>Le tracker joue tes gammes grâce à la vue <b>SCALE</b> : 12 degrés, chacun activé ou non, avec un décalage. Le décalage du tracker est en centièmes de demi-ton = <b>en cents</b> (−0.14 = −14 cents).</p>
<p>Recette : choisis ou construis une gamme dans le <b>LABO</b>, joue-la au <b>CLAVIER</b> avec le bourdon, puis <b>Envoyer vers SCALE</b>. Dans le tracker, mets cette gamme par défaut (PRJ ▸ SCALE) ou change de gamme en cours de morceau avec l'effet <b>SCG</b> (toutes les pistes) ou <b>SCA</b> (une piste).</p>
<p class="mn">Astuces : les gammes justes sonnent mieux avec des sons riches (dents de scie, cordes) et des notes tenues ; garde la tonique de la gamme = TONALITÉ du projet, sinon les décalages tombent sur les mauvaises notes. Pour la batterie, mets TRANSP. = OFF dans INS.</p>`}
];
function lessonAct(a){
 const b=base()*2;
 if(a==='cent1')seq([b,b*c2r(cent)],.7);else if(a==='cent2')chord([b,b*c2r(cent)],2);
 else if(a==='beat'){const ac=ctx();if(!ac)return;const sv=S.timbre;if(sv===3)S.timbre=0;const t=ac.currentTime+.02;tone(440,t,4,.7);tone(440+beat,t,4,.7);S.timbre=sv}
 else if(a==='q5p')chord([b,b*1.5],3);else if(a==='q5e')chord([b,b*c2r(700)],3);else if(a==='hunt')chord([b,b*c2r(700+hunt)],3);
 else if(a==='m3p')chord([b,b*1.25,b*1.5],3);else if(a==='m3e')chord([b,b*c2r(400),b*c2r(700)],3);
 else if(/^h\d+$/.test(a)){const n=+a.slice(1);chord([base()/2,base()/2*n],2.2,.9)}
 else if(a==='h4567')chord([4,5,6,7].map(n=>base()/2*n),3.5);
 else if(a==='hseq')seq([8,9,10,11,12,13,14,15,16].map(n=>base()/2*n),.35);
 else if(a==='rast'||a==='rastE'||a==='bay'){const L=a==='bay'?[0,150,300,500,700,800,1000,1200]:a==='rast'?[0,200,350,500,700,900,1050,1200]:[0,200,400,500,700,900,1100,1200];const up=L.map(c=>b*c2r(c));seq(up.concat(up.slice(0,-1).reverse()),.32)}
 else if(a==='load7'){loadPre(7);S.tab='lab';LS('tracker.micro.tab','lab')}
 else if(/^pre\d+$/.test(a)){const p=PRE[+a.slice(3)],up=p[1].concat([1200]).map(c=>b*c2r(c));seq(up.concat(up.slice(0,-1).reverse()),.3)}
}

/* ---------- interface ---------- */
const css=`
#micro{flex:1;display:flex;flex-direction:column;min-height:0;padding:0 8px 10px;gap:6px}
#micro[hidden]{display:none}
#mbar{display:flex;gap:5px;align-items:center;flex-wrap:wrap}
#mbar button{min-height:36px;padding:0 8px;border:1px solid #2f3540;border-radius:8px;background:#12151b;color:var(--ink);font:700 11px 'JetBrains Mono',monospace}
#micro .mrow button,#micro .mgr button,#micro select{min-height:38px;padding:0 10px;border:1px solid #2f3540;border-radius:8px;background:#12151b;color:var(--ink);font:700 12px 'JetBrains Mono',monospace}
#mbar .on{background:var(--acc);color:#04140d;border-color:var(--acc)}
#mbar .sp{flex:1}
#mbody{flex:1;overflow:auto;background:var(--scr);border:1px solid #1b1f27;border-radius:8px;padding:10px 12px;font-size:14px;line-height:1.5;color:var(--ink);-webkit-overflow-scrolling:touch}
#mbody h3{margin:4px 0 8px;color:var(--acc);font-size:15px}
#mbody p{margin:6px 0}#mbody .mn{color:#8a91a0;font-size:12.5px}
#mbody b{color:#fff}
#micro .mrow{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
#micro .mrow .p,#mbar .p{background:var(--acc);color:#04140d;border-color:var(--acc)}
#micro .mgr{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin:8px 0}
#micro .mgr.g2{grid-template-columns:repeat(2,1fr)}
#micro .mgr button{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px;min-height:46px}
#micro .mgr small{font-weight:400;color:#8a91a0;font-size:10.5px}
#micro input[type=range]{width:100%;accent-color:var(--acc);height:28px}
#mles{display:flex;gap:4px;overflow-x:auto;padding-bottom:4px;margin-bottom:6px}
#mles button{flex:none;min-height:32px;padding:0 9px;border:1px solid #2f3540;border-radius:16px;background:#12151b;color:#9aa1b0;font:600 11px 'JetBrains Mono',monospace}
#mles .on{color:#04140d;background:var(--acc);border-color:var(--acc)}
.mlab{display:grid;grid-template-columns:2.6em 2.6em 1fr 4.2em;gap:4px 8px;align-items:center;margin:8px 0}
.mlab .n{font-weight:700}.mlab .n.off{color:#4a505c}
.mlab button{min-height:34px;border:1px solid #2f3540;border-radius:7px;background:#12151b;color:var(--ink);font:700 11px 'JetBrains Mono',monospace;padding:0}
.mlab .en.on{background:#1d6b4f;color:#fff}
.mlab .info{font-size:11.5px;color:#8a91a0;line-height:1.25}
.mlab .info b{color:#ffcf5c}
.mlab .sel{outline:2px solid var(--acc)}
.mfine{display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin:6px 0}
.mfine button{min-height:36px;min-width:44px;border:1px solid #2f3540;border-radius:7px;background:#12151b;color:var(--ink);font:700 12px 'JetBrains Mono',monospace}
#mcirc{display:block;margin:4px auto;max-width:300px;width:100%}
.mkb{display:grid;gap:5px;margin:8px 0;touch-action:none}
.mkb button{min-height:64px;border:0;border-radius:9px;background:var(--btn);color:#e8ecf3;font:700 13px 'JetBrains Mono',monospace;box-shadow:inset 0 -3px 0 #000;display:flex;flex-direction:column;align-items:center;justify-content:center;user-select:none}
.mkb button small{font-weight:400;font-size:10.5px;color:#ffcf5c}
.mkb button.dn{background:var(--acc);color:#04140d}.mkb button.dn small{color:#04140d}
.mkb button.t{border:1px solid var(--acc)}
`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const root=document.createElement('div');root.id='micro';root.hidden=true;
root.innerHTML='<div id="mbar"><button data-t="lec">LEÇONS</button><button data-t="kb">CLAVIER</button><button data-t="lab">LABO</button><span class="sp"></span><button id="mtim"></button><button id="mdr">BOURDON</button><button id="mhl">?</button></div><div id="mbody"></div>';
($('#orca')||$('#seq')||document.body.lastChild).after(root);
const body=$('#mbody');

function circle(){
 const W=300,c=W/2,r=118,pt=(cents,rr)=>{const a=cents/1200*2*Math.PI-Math.PI/2;return[c+rr*Math.cos(a),c+rr*Math.sin(a)]};
 let s=`<svg id="mcirc" viewBox="0 0 ${W} ${W}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#2a2f3a" stroke-width="2"/>`;
 for(let d=0;d<12;d++){const[a,b]=pt(d*100,r-8),[x,y]=pt(d*100,r+8),[tx,ty]=pt(d*100,r+20);s+=`<line x1="${a}" y1="${b}" x2="${x}" y2="${y}" stroke="#3a404b" stroke-width="2"/><text x="${tx}" y="${ty+4}" fill="#5f6676" font-size="11" text-anchor="middle">${NN[(d+S.key)%12]}</text>`}
 [['3/2',702],['4/3',498],['5/4',386],['6/5',316],['5/3',884],['7/4',969],['9/8',204],['15/8',1088]].forEach(([n,cc])=>{const[x,y]=pt(cc,r-22);s+=`<circle cx="${x}" cy="${y}" r="3" fill="#ffcf5c" opacity=".55"/><text x="${x}" y="${y-6}" fill="#ffcf5c" opacity=".7" font-size="9" text-anchor="middle">${n}</text>`});
 for(let d=0;d<12;d++){if(!S.lab.en[d])continue;const cc=100*d+S.lab.off[d],[x,y]=pt(cc,r),[a,b]=pt(cc,r-40);s+=`<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="${d===S.sel?'#3df2b0':'#1d6b4f'}" stroke-width="${d===S.sel?2:1}"/><circle cx="${x}" cy="${y}" r="${d===S.sel?8:6}" fill="#3df2b0"/>`}
 return s+`<text x="${c}" y="${c+4}" fill="#8a91a0" font-size="11" text-anchor="middle">1200 c = octave</text></svg>`;
}
function info(d){const L=S.lab,cc=100*d+L.off[d],nr=nearRatio(cc,12);return`${Math.round(cc)} c`+(nr?` · ≈ <b>${nr.p}/${nr.q}</b>${Math.abs(nr.e)>=.5?' ('+sgn(nr.e)+')':''}${NAMES[nr.p+'/'+nr.q]?' '+NAMES[nr.p+'/'+nr.q]:''}`:' · pas de rapport simple proche')}
function draw(){
 if(root.hidden)return;
 root.querySelectorAll('#mbar [data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===S.tab));
 $('#mtim').textContent=TIM[S.timbre]+(S.timbre===3?' '+T.hex(S.ins):'');$('#mdr').classList.toggle('on',!!S.drone);
 const sc=body.scrollTop;let h='';
 if(S.tab==='lec'){
  h='<div id="mles">'+LES.map((l,i)=>`<button data-l="${i}" class="${i===S.lesson?'on':''}">${i+1}</button>`).join('')+'</div>';
  const L=LES[S.lesson];h+='<h3>'+esc(L.t)+'</h3>'+L.h()+'<div class="mrow">'+(S.lesson>0?'<button data-l="'+(S.lesson-1)+'">◀ Précédente</button>':'')+(S.lesson<LES.length-1?'<button class="p" data-l="'+(S.lesson+1)+'">Suivante ▶</button>':'<button class="p" data-t2="lab">Aller au LABO ▶</button>')+'</div>';
 }else if(S.tab==='kb'){
  const on=[];for(let d=0;d<12;d++)if(S.lab.en[d])on.push(d);
  const keys=[];for(let o=0;o<2;o++)on.forEach(d=>keys.push([d,o]));keys.push([0,2]);
  const cols=Math.min(on.length+1,8);
  const tabs=`<div class="mrow"><button data-a="kbh" class="${S.kbm==='hex'?'p':''}">GRILLE HEX</button><button data-a="kbl" class="${S.kbm!=='hex'?'p':''}">TOUCHES</button><button data-a="o-">Octave −</button><button data-a="o+">Octave +</button></div>`;
  if(S.kbm==='hex'){const M=hexMap();
  h=tabs+`<div class="mrow"><select id="medo">${EDOS.map(n=>`<option value="${n}" ${n===S.edo?'selected':''}>${n?n+' notes égales (EDO '+n+')':'MA GAMME (labo) : '+esc(S.lab.name)}</option>`).join('')}</select><button data-a="hr-">−</button><button data-a="hr+">+</button></div>
  <div class="mrow"><button data-a="lay" class="p">${S.lay==='wh'?'DISPOSITION : WICKI-HAYDEN':'DISPOSITION : BOSANQUET'}</button><button data-a="rec" class="${S.rec?'p':''}" style="${S.rec?'background:#ff5a5a;border-color:#ff5a5a;color:#fff':''}">${S.rec?'● ÉCRIT DANS LA PHRASE':'○ ÉCRIRE DANS LA PHRASE'}</button></div>
  ${S.rec?(()=>{const f=T.phraseInfo();return`<p class="mn" id="mrecinfo">Phrase <b>${T.hex(f.id)}</b>, ligne <b>${T.hex(f.r)}</b>, instrument ${T.hex(f.ins)}${S.last?' · dernière note '+esc(S.last):''}. Chaque touche écrit sa note et descend d'une ligne. ${S.edo===24?'Pour l\'entendre juste dans le tracker, garde une gamme chromatique ou en 24 degrés (vue SCALE).':''}</p>`})():''}
  <p class="mn">${S.lay==='wh'?`→ = un ton (${M.tone} pas), ↗ = une quinte (${M.fifth} pas), ↖ = une quarte (${M.fourth} pas). Deux rangées plus haut, même colonne = une octave. Accord majeur : la touche, → → (tierce) et ↗ (quinte).`:`Bosanquet : → = un ton (${M.tone} pas), ↗ = un demi-ton diatonique (${M.ur} pas), ↖ = ${M.ul} pas. Deux rangées plus haut = ${M.ur+M.ul} pas plus aigu : en 31 ou 53, ce sont les toutes petites nuances entre les notes du piano.`}${S.edo?' 1 pas = '+(1200/S.edo).toFixed(1)+' cents.':''} Une forme d'accord se joue pareil partout. Glisse le doigt d'une touche à l'autre. Vert = tonique.</p>
  ${hexSVG()}
  <p class="mn">${S.edo?'En EDO '+S.edo+', l\'octave est coupée en '+S.edo+' pas égaux ; les touches marquées d\'une lettre tombent pile sur le piano, les autres affichent la note la plus proche et l\'écart. Le tracker ne joue pour l\'instant que des gammes à 12 degrés : ces tempéraments sont à explorer ici.':'Les touches grises sont les degrés désactivés de ta gamme.'}</p>`;
  }else
  h=tabs+`<h3>${esc(S.lab.name)} · tonique ${NN[S.key]}</h3><p class="mn">Maintiens une touche pour tenir la note. Le chiffre jaune = écart avec le piano. Allume le BOURDON (en haut) : les écarts deviennent évidents.</p>
  <div class="mrow"><button data-a="cmp" class="${S.cmp?'p':''}">${S.cmp?'JOUE : 12-TET':'JOUE : MA GAMME'}</button></div>
  <div class="mkb" style="grid-template-columns:repeat(${cols},1fr)">${keys.map(([d,o])=>`<button data-k="${d},${o}" class="${d===0?'t':''}">${NN[(d+S.key)%12]}<small>${S.cmp?'0':sgn(S.lab.off[d])}</small></button>`).join('')}</div>
  <p class="mn">Astuce : alterne MA GAMME / 12-TET sur la même mélodie pour entendre ce qui change.</p>`;
 }else{
  const L=S.lab;
  h=`<h3>LABO</h3><div class="mrow"><select id="mpre"><option value="">Charger une gamme…</option>${PRE.map((p,i)=>`<option value="${i}">${esc(p[0])}</option>`).join('')}<option value="s">Depuis une SCALE du tracker…</option></select><button data-a="name">Nom : ${esc(L.name)}</button></div>
  ${L.note?'<p class="mn">'+esc(L.note)+'</p>':''}${circle()}
  <div class="mrow"><span style="align-self:center">Tonique</span><button data-a="k-">◀</button><button data-a="kplay"><b>${NN[S.key]}</b></button><button data-a="k+">▶</button><button data-a="scale">Gamme ▲▼</button><button data-a="chord">Accord 1-3-5</button></div>
  <div class="mlab">${Array.from({length:12},(_,d)=>`<span class="n ${L.en[d]?'':'off'}">${NN[(d+S.key)%12]}</span><button class="en ${L.en[d]?'on':''}" data-en="${d}">${L.en[d]?'ON':'--'}</button><span class="info ${d===S.sel?'sel':''}" data-sl="${d}">${L.en[d]?info(d):'<i>inactive</i>'}</span><button data-pl="${d}" class="${d===S.sel?'sel':''}">${sgn(L.off[d])}c ▶</button>`).join('')}</div>
  <p>Degré sélectionné : <b>${NN[(S.sel+S.key)%12]}</b> (${sgn(L.off[S.sel])} cents par rapport au piano)</p>
  <div class="mfine"><button data-f="-10">−10</button><button data-f="-1">−1</button><button data-f="1">+1</button><button data-f="10">+10</button><button data-a="pure">Accorder pur</button><button data-a="zero">0</button><button data-a="cmpd">Comparer</button></div>
  <p class="mn">« Accorder pur » cale le degré sur le rapport simple le plus proche (sans battement avec la tonique). « Comparer » joue la tonique + ce degré, d'abord au piano, puis dans ta gamme.</p>
  <h3>Envoyer vers le tracker</h3><div class="mrow"><select id="mslot">${Array.from({length:16},(_,i)=>{const s=T.P.scales&&T.P.scales[i];return`<option value="${i}" ${i===S.slot?'selected':''}>SCALE ${T.hex(i)}${s?' · '+esc(s.name):''}${i===0?' (chromatique par défaut)':''}</option>`}).join('')}</select><button class="p" data-a="send">Envoyer</button></div>
  <p class="mn">Envoie les 12 degrés et leurs décalages dans cette SCALE et règle la TONALITÉ du projet sur ${NN[S.key]}. Ensuite : PRJ ▸ SCALE pour l'utiliser par défaut, ou l'effet SCG/SCA.</p>`;
 }
 body.innerHTML=h;body.scrollTop=sc;
}
function loadPre(i){const p=PRE[i];S.lab=fromCents(p[0],p[1]);S.lab.note=p[2];S.sel=0}
function send(){
 const P=T.P;if(!P.scales){T.toast&&T.toast('SCALES INDISPONIBLES');return}
 const L=S.lab;P.scales[S.slot]={name:L.name.toUpperCase().slice(0,14),en:L.en.slice(),off:L.off.map(Math.round)};P.key=S.key;T.dirty();
 T.openMod(`<h2>Gamme envoyée</h2><p><b>${esc(L.name)}</b> est dans SCALE ${T.hex(S.slot)}, tonalité du projet : ${NN[S.key]}.</p><p>Pour l'entendre dans tes morceaux : PRJ ▸ SCALE → ${T.hex(S.slot)} (gamme par défaut), ou un effet SCG ${(S.key).toString(16).toUpperCase()}${S.slot.toString(16).toUpperCase()} dans une phrase.</p><div class="row"><button class="p" id="mgo">Ouvrir dans SCALE</button><button id="mdef">En faire la gamme par défaut</button><button data-x>Rester ici</button></div>`);
 $('#mgo').onclick=()=>{T.closeMod();stopAll();T.openScale(S.slot)};
 $('#mdef').onclick=()=>{P.scale=S.slot;T.dirty();T.closeMod();toast('GAMME PAR DÉFAUT : '+T.hex(S.slot))};
}
function toast(s){const b=$('#mhl');const o=b.textContent;b.textContent=s;setTimeout(()=>{b.textContent=o},1500)}

/* ---------- événements ---------- */
root.addEventListener('click',e=>{
 const el=e.target.closest('button,[data-sl]');if(!el||!root.contains(el))return;T.vib&&T.vib(5);
 const d=el.dataset;
 if(d.t){S.tab=d.t;LS('tracker.micro.tab',S.tab);draw();body.scrollTop=0;return}
 if(d.t2){S.tab=d.t2;LS('tracker.micro.tab',S.tab);draw();body.scrollTop=0;return}
 if(d.l!=null){S.lesson=+d.l;draw();body.scrollTop=0;return}
 if(d.en!=null){const k=+d.en;if(k===0){toast('LA TONIQUE RESTE ACTIVE');return}S.lab.en[k]^=1;S.sel=k;draw();return}
 if(d.sl!=null){S.sel=+d.sl;draw();return}
 if(d.pl!=null){S.sel=+d.pl;const f=degF(S.sel);tone(f,null,1.2);draw();return}
 if(d.f!=null){const k=S.sel;S.lab.off[k]=clamp(S.lab.off[k]+ +d.f,-100,100);if(!S.lab.en[k])S.lab.en[k]=1;tone(degF(k),null,.8);draw();return}
 const a=d.a;if(!a)return;const L=S.lab;
 if(a==='o-'){S.oct=clamp(S.oct-1,-2,2);draw()}else if(a==='o+'){S.oct=clamp(S.oct+1,-2,2);draw()}
 else if(a==='cmp'){S.cmp=!S.cmp;draw()}
 else if(a==='kbh'||a==='kbl'){S.kbm=a==='kbh'?'hex':'list';LS('tracker.micro.kbm',S.kbm);draw()}
 else if(a==='rec'){if(S.edo&&S.edo!==12&&S.edo!==24){toast('ÉCRITURE : 12 OU 24 SEULEMENT');return}S.rec=!S.rec;draw()}
 else if(a==='lay'){S.lay=S.lay==='wh'?'bos':'wh';LS('tracker.micro.lay',S.lay);draw()}
 else if(a==='hr-'||a==='hr+'){S.hrows=clamp(S.hrows+(a==='hr+'?1:-1),4,12);LS('tracker.micro.hr',S.hrows);draw()}
 else if(a==='k-'||a==='k+'){S.key=(S.key+(a==='k+'?1:11))%12;if(S.drone){S.drone();S.drone=tone(base()/2,null,null,.7)}draw()}
 else if(a==='kplay')tone(base(),null,1);
 else if(a==='scale'){const cs=labCents().concat([1200]).map(c=>base()*c2r(c));seq(cs.concat(cs.slice(0,-1).reverse()),.3)}
 else if(a==='chord'){const on=[];for(let k=0;k<12;k++)if(L.en[k])on.push(k);if(on.length<5){toast('IL FAUT 5 DEGRÉS');return}chord([on[0],on[2],on[4]].map(k=>degF(k)),3)}
 else if(a==='pure'){const k=S.sel,nr=nearRatio(100*k+L.off[k],60);if(!nr){toast('AUCUN RAPPORT SIMPLE');return}L.off[k]=clamp(Math.round(r2c(nr.p/nr.q)-100*k),-100,100);L.en[k]=1;chord([base(),degF(k)],2.2);draw()}
 else if(a==='zero'){L.off[S.sel]=0;draw()}
 else if(a==='cmpd'){const k=S.sel,ac=ctx();if(!ac)return;const t=ac.currentTime+.03;[[degF(k,true),0],[degF(k),2]].forEach(([f,dt])=>{tone(base(),t+dt,1.8,.7);tone(f,t+dt,1.8,.7)})}
 else if(a==='name'){const n=prompt('Nom de la gamme',L.name);if(n!=null&&n.trim()){L.name=n.trim().slice(0,14);draw()}}
 else if(a==='send')send();
 else lessonAct(a);
});
root.addEventListener('input',e=>{const r=e.target.dataset&&e.target.dataset.r;if(!r)return;const v=+e.target.value,o=body.querySelector('#mv'+r);
 if(r==='cent'){cent=v;if(o)o.textContent=v+' cents'}if(r==='beat'){beat=v;if(o)o.textContent=(440+v)+' Hz → '+v+' battement(s) par seconde'}if(r==='hunt'){hunt=v;if(o)o.textContent=sgn(v)+' cents'}});
root.addEventListener('change',e=>{
 if(e.target.id==='mpre'){const v=e.target.value;if(v==='s'){scaleMenu();return}if(v!==''){loadPre(+v);draw()}}
 if(e.target.id==='mslot'){S.slot=+e.target.value}
 if(e.target.id==='medo'){S.edo=+e.target.value;if(S.edo&&S.edo!==12&&S.edo!==24)S.rec=false;LS('tracker.micro.edo',S.edo);draw()}
});
function scaleMenu(){const P=T.P;T.openMod('<h2>Charger une SCALE du tracker</h2><div class="row">'+Array.from({length:16},(_,i)=>{const s=P.scales&&P.scales[i];return'<button data-ms="'+i+'">'+T.hex(i)+(s?' '+esc(s.name):'')+'</button>'}).join('')+'<button data-x>Annuler</button></div>');
 document.querySelectorAll('[data-ms]').forEach(b=>b.onclick=()=>{const s=P.scales[+b.dataset.ms];if(s&&s.n===24){T.closeMod();toast('GAMME 24 : JOUE-LA EN EDO 24');S.edo=24;S.tab='kb';draw();return}if(s){S.lab={name:s.name,en:s.en.slice(),off:s.off.map(v=>clamp(Math.round(v),-100,100))};S.lab.en[0]=1;S.key=P.key||0;S.slot=+b.dataset.ms}T.closeMod();draw()})}
/* clavier : appui maintenu */
const held=new Map();
/* grille hex : multi-touch et glissando */
function hexAt(x,y){const el=document.elementFromPoint(x,y);const g=el&&el.closest&&el.closest('#mhex [data-h]');return g||null}
function hexOn(g,on){const p=g&&g.querySelector('polygon');if(!p)return;if(on){p.dataset.f=p.getAttribute('fill');p.setAttribute('fill','#3df2b0')}else if(p.dataset.f)p.setAttribute('fill',p.dataset.f)}
root.addEventListener('pointerdown',e=>{const g=e.target.closest&&e.target.closest('#mhex [data-h]');if(!g)return;e.preventDefault();T.vib&&T.vib(4);const st=+g.dataset.h;
 held.set(e.pointerId,{g,hex:1,stop:tone(hexF(st),null,null,.75)});hexOn(g,1);if(S.rec)recNote(st);try{$('#mhex').setPointerCapture(e.pointerId)}catch(_){}});
root.addEventListener('pointermove',e=>{const h=held.get(e.pointerId);if(!h||!h.hex)return;const g=hexAt(e.clientX,e.clientY);if(!g||g===h.g)return;h.stop();hexOn(h.g,0);h.g=g;hexOn(g,1);h.stop=tone(hexF(+g.dataset.h),null,null,.75)});
root.addEventListener('pointerdown',e=>{const b=e.target.closest('.mkb [data-k]');if(!b)return;e.preventDefault();T.vib&&T.vib(5);const[d,o]=b.dataset.k.split(',').map(Number),f=degF(d,S.cmp)*Math.pow(2,o);held.set(e.pointerId,{b,stop:tone(f,null,null,.8)});b.classList.add('dn');try{b.setPointerCapture(e.pointerId)}catch(_){}});
const up=e=>{const h=held.get(e.pointerId);if(!h)return;held.delete(e.pointerId);h.stop();if(h.hex)hexOn(h.g,0);else h.b.classList.remove('dn')};
['pointerup','pointercancel'].forEach(ev=>root.addEventListener(ev,up));
$('#mtim').addEventListener('click',()=>{
 if(S.timbre===2){S.timbre=3;T.openMod('<h2>Instrument du tracker</h2><p>Choisis l\'instrument qui joue dans l\'atelier.</p><div class="row">'+Array.from({length:16},(_,i)=>'<button data-mi="'+i+'">'+esc(T.instName(i))+'</button>').join('')+'</div><div class="row"><button data-x>OK</button></div>');document.querySelectorAll('[data-mi]').forEach(b=>b.onclick=()=>{S.ins=+b.dataset.mi;T.closeMod();draw()})}
 else S.timbre=(S.timbre+1)%4;LS('tracker.micro.tim',S.timbre===3?3:S.timbre);draw()});
$('#mdr').addEventListener('click',()=>droneToggle());
$('#mhl').addEventListener('click',help);
function help(){T.openMod(`<h2>Atelier MICRO</h2><dl>
<dt>LEÇONS</dt><dd>8 petites leçons à écouter, dans l'ordre : le cent, les battements, la quinte et la tierce pures, les harmoniques, les quarts de ton, les gammes du monde, puis comment composer avec dans le tracker.</dd>
<dt>CLAVIER</dt><dd>GRILLE HEX : clavier isomorphe (→ ton, ↗ quinte, ↖ quarte), jouable en multi-touch et en glissant ; joue ta gamme du LABO ou un tempérament égal à 12, 17, 19, 22, 24, 31, 41 ou 53 notes. TOUCHES : la gamme du LABO sur deux octaves. Le BOURDON (en haut) tient la tonique : indispensable pour entendre les micro-intervalles. « JOUE : 12-TET » rejoue la même chose au piano, pour comparer.</dd>
<dt>LABO</dt><dd>12 degrés, comme la vue SCALE du tracker : chacun actif ou non, décalé de −100 à +100 cents. Le cercle montre l'octave : traits gris = piano, points jaunes = rapports purs, points verts = ta gamme. « Accorder pur » cale un degré sur le rapport simple le plus proche. « Envoyer » l'écrit dans une SCALE du tracker.</dd>
<dt>ÉCRIRE</dt><dd>Dans GRILLE HEX (MA GAMME, 12 ou 24), « ÉCRIRE DANS LA PHRASE » note chaque touche dans la phrase ouverte du tracker, à la ligne du curseur, puis descend. En 24, les quarts de ton s'écrivent C+4, Dd4… Choisis le timbre INS pour entendre l'instrument de la phrase.</dd>
<dt>TIMBRE</dt><dd>SINUS (pur), DENT DE SCIE (battements bien audibles), ORGUE, ou un instrument du tracker.</dd>
<dt>Limite</dt><dd>12 degrés par octave, comme le M8 : les maqams, gamelans et tempéraments historiques passent ; les gammes à 19, 24 ou 31 notes viendront plus tard.</dd></dl><div class="row"><button data-x>Fermer</button></div>`)}

window.MICRO={show:on=>{root.hidden=!on;if(!on)stopAll();draw()},draw,stop:stopAll,help};
try{if(LS('tracker.mode')==='micro')T.setMode('micro')}catch(e){}
})();
