/* Mode ORCA : le séquenceur ésotérique d'Orca dans le tracker.
   Moteur porté depuis Orca de Hundred Rabbits (github.com/hundredrabbits/Orca, licence MIT,
   Copyright (c) 2017 Hundredrabbits) : mêmes opérateurs, même ordre d'exécution, mêmes verrous.
   L'opérateur : joue les instruments du tracker (canal → instrument) et/ou sort en Web MIDI. */
(function(){
'use strict';
const T=window.TRK;if(!T)return;
const $=s=>document.querySelector(s);
const KEYS='0123456789abcdefghijklmnopqrstuvwxyz'.split('');
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};

/* =================== moteur =================== */
function Orca(){this.w=1;this.h=1;this.f=0;this.g=['.'];this.locks=[];this.runtime=[];this.variables={}}
const OP=Orca.prototype;
OP.load=function(w,h,s,f){this.w=w;this.h=h;this.f=f||0;const a=new Array(w*h).fill('.');s=s||'';for(let i=0;i<a.length&&i<s.length;i++)a[i]=this.isAllowed(s[i])?s[i]:'.';this.g=a;this.locks=new Array(w*h);this.runtime=[];return this};
OP.str=function(){return this.g.join('')};
OP.inBounds=function(x,y){return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<this.w&&y>=0&&y<this.h};
OP.indexAt=function(x,y){return this.inBounds(x,y)?x+this.w*y:-1};
OP.glyphAt=function(x,y){const i=this.indexAt(x,y);return i<0?'':this.g[i]};
OP.isAllowed=function(g){return g==='.'||!!LIB[String(g).toLowerCase()]};
OP.write=function(x,y,g){if(!g||typeof g!=='string'||g.length!==1||!this.inBounds(x,y)||this.glyphAt(x,y)===g)return false;this.g[this.indexAt(x,y)]=this.isAllowed(g)?g:'.';return true};
OP.lock=function(x,y){this.locks[this.indexAt(x,y)]=true};
OP.lockAt=function(x,y){return this.locks[this.indexAt(x,y)]===true};
OP.keyOf=function(v,uc){const k=KEYS[v%36];return uc&&k?k.toUpperCase():k};
OP.valueOf=function(g){return!g||g==='.'||g==='*'?0:KEYS.indexOf(String(g).toLowerCase())};
OP.valueIn=function(k){return this.variables[k]||'.'};
OP.parse=function(){const a=[];for(let y=0;y<this.h;y++)for(let x=0;x<this.w;x++){const g=this.g[x+this.w*y];if(g==='.'||!this.isAllowed(g))continue;a.push(new Op(this,x,y,g))}return a};
OP.run=function(){this.runtime=this.parse();this.locks=new Array(this.w*this.h);this.variables={};for(const op of this.runtime){if(this.lockAt(op.x,op.y))continue;if(op.passive||op.hasNeighbor('*'))op.run()}this.f++};
OP.getBlock=function(x,y,w,h){const L=[];for(let j=y;j<y+h;j++){let l='';for(let i=x;i<x+w;i++)l+=this.glyphAt(i,j)||'.';L.push(l)}return L.join('\n')};
OP.writeBlock=function(x,y,block){if(!block)return;block.split(/\r?\n/).forEach((line,j)=>{for(let i=0;i<line.length;i++){const g=line[i];if(this.inBounds(x+i,y+j))this.g[this.indexAt(x+i,y+j)]=this.isAllowed(g)?g:'.'}})};

function Op(o,x,y,g){
 const k=g.toLowerCase(),D=LIB[k],passive=D.nul?false:D.special?true:g===g.toUpperCase();
 this.o=o;this.x=x;this.y=y;this.passive=passive;this.draw=passive;this.glyph=passive?k.toUpperCase():k;this.name=D.name;this.def=D;this.ports={};
 if(D.init)D.init(this);if(D.draw===false)this.draw=false;
}
const PP=Op.prototype;
PP.listen=function(port,toValue){
 if(!port)return toValue?0:'.';
 const g=this.o.glyphAt(this.x+port.x,this.y+port.y),glyph=(g==='.'||g==='*')&&port.default?port.default:g;
 if(toValue){const min=port.clamp&&port.clamp.min?port.clamp.min:0,max=port.clamp&&port.clamp.max?port.clamp.max:36;return clamp(this.o.valueOf(glyph),min,max)}
 return glyph;
};
PP.output=function(g,port){port=port||this.ports.output;if(!port||!g)return;this.o.write(this.x+port.x,this.y+port.y,this.shouldUpperCase()?String(g).toUpperCase():g)};
PP.bang=function(b){const p=this.ports.output;if(!p)return;this.o.write(this.x+p.x,this.y+p.y,b?'*':'.');this.o.lock(this.x+p.x,this.y+p.y)};
PP.run=function(force){
 if(this.def.run){this.def.run(this,!!force);return}
 const payload=this.def.op?this.def.op(this,!!force):undefined;
 for(const id in this.ports){const p=this.ports[id];if(p.bang)continue;this.o.lock(this.x+p.x,this.y+p.y)}
 if(this.ports.output){if(this.ports.output.bang===true)this.bang(payload);else this.output(payload)}
};
PP.lockSelf=function(){this.o.lock(this.x,this.y)};
PP.replace=function(g){this.o.write(this.x,this.y,g)};
PP.erase=function(){this.replace('.')};
PP.explode=function(){this.replace('*')};
PP.move=function(dx,dy){const x=this.x+dx,y=this.y+dy;if(!this.o.inBounds(x,y)||this.o.glyphAt(x,y)!=='.'){this.explode();return}this.erase();this.x=x;this.y=y;this.replace(this.glyph);this.lockSelf()};
PP.hasNeighbor=function(g){const o=this.o;return o.glyphAt(this.x+1,this.y)===g||o.glyphAt(this.x-1,this.y)===g||o.glyphAt(this.x,this.y+1)===g||o.glyphAt(this.x,this.y-1)===g};
PP.addPort=function(n,p){this.ports[n]=p};
PP.getPorts=function(){const a=[];if(this.draw)a.push([this.x,this.y,0,this.name]);if(!this.passive)return a;for(const id in this.ports){const p=this.ports[id];a.push([this.x+p.x,this.y+p.y,p.output?3:p.x<0||p.y<0?1:2,this.glyph+'-'+id])}return a};
PP.shouldUpperCase=function(){const p=this.ports.output;if(!p||!p.sensitive)return false;const v=this.listen({x:1,y:0});if(v.toLowerCase()===v.toUpperCase())return false;return v.toUpperCase()===v};

const LIB={};
const out=(o={})=>Object.assign({x:0,y:1,output:true},o);
const AB=o=>{o.ports.a={x:-1,y:0};o.ports.b={x:1,y:0};o.ports.output=out({sensitive:true})};
LIB.a={name:'add',init:AB,op:o=>o.o.keyOf(o.listen(o.ports.a,true)+o.listen(o.ports.b,true))};
LIB.b={name:'subtract',init:AB,op:o=>o.o.keyOf(Math.abs(o.listen(o.ports.b,true)-o.listen(o.ports.a,true)))};
LIB.c={name:'clock',init:o=>{o.ports.rate={x:-1,y:0,clamp:{min:1}};o.ports.mod={x:1,y:0};o.ports.output=out({sensitive:true})},op:o=>{const r=o.listen(o.ports.rate,true),m=o.listen(o.ports.mod,true);return o.o.keyOf(Math.floor(o.o.f/r)%m)}};
LIB.d={name:'delay',init:o=>{o.ports.rate={x:-1,y:0,clamp:{min:1}};o.ports.mod={x:1,y:0,clamp:{min:1}};o.ports.output=out({bang:true})},op:o=>{const r=o.listen(o.ports.rate,true),m=o.listen(o.ports.mod,true);return o.o.f%(m*r)===0||m===1}};
const mover=(name,dx,dy)=>({name,draw:false,op:o=>{o.move(dx,dy);o.passive=false}});
LIB.e=mover('east',1,0);LIB.n=mover('north',0,-1);LIB.s=mover('south',0,1);LIB.w=mover('west',-1,0);
LIB.f={name:'if',init:o=>{o.ports.a={x:-1,y:0};o.ports.b={x:1,y:0};o.ports.output=out({bang:true})},op:o=>o.listen(o.ports.a)===o.listen(o.ports.b)};
LIB.g={name:'generator',init:o=>{o.ports.x={x:-3,y:0};o.ports.y={x:-2,y:0};o.ports.len={x:-1,y:0,clamp:{min:1}}},op:o=>{
 const len=o.listen(o.ports.len,true),x=o.listen(o.ports.x,true),y=o.listen(o.ports.y,true)+1;
 for(let i=0;i<len;i++){const ip={x:i+1,y:0},op={x:x+i,y,output:true};o.addPort('in'+i,ip);o.addPort('out'+i,op);o.output(String(o.listen(ip)),op)}}};
LIB.h={name:'halt',init:o=>{o.ports.output=out({reader:true})},op:o=>{o.o.lock(o.x,o.y+1);return o.listen(o.ports.output,true)}};
LIB.i={name:'increment',init:o=>{o.ports.step={x:-1,y:0};o.ports.mod={x:1,y:0};o.ports.output=out({sensitive:true,reader:true})},op:o=>{const s=o.listen(o.ports.step,true),m=o.listen(o.ports.mod,true),v=o.listen(o.ports.output,true);return m?o.o.keyOf((v+s)%m):'0'}};
LIB.j={name:'jumper',op:o=>{const v=o.listen({x:0,y:-1});if(v!='J'){let i=0;while(o.o.inBounds(o.x,o.y+i)){if(o.listen({x:0,y:++i})!=o.glyph)break}o.addPort('input',{x:0,y:-1});o.addPort('output',{x:0,y:i,output:true});return v}}};
LIB.k={name:'konkat',init:o=>{o.ports.len={x:-1,y:0,clamp:{min:1}}},op:o=>{const len=o.listen(o.ports.len,true);for(let i=0;i<len;i++){const key=o.o.glyphAt(o.x+i+1,o.y);o.o.lock(o.x+i+1,o.y);if(key==='.')continue;const ip={x:i+1,y:0},op={x:i+1,y:1,output:true};o.addPort('in'+i,ip);o.addPort('out'+i,op);o.output(String(o.o.valueIn(key)),op)}}};
LIB.l={name:'lesser',init:AB,op:o=>{const a=o.listen(o.ports.a,true),b=o.listen(o.ports.b,true);return o.o.keyOf(a>b?b:a)}};
LIB.m={name:'multiply',init:AB,op:o=>o.o.keyOf(o.listen(o.ports.a,true)*o.listen(o.ports.b,true))};
LIB.o={name:'read',init:o=>{o.ports.x={x:-2,y:0};o.ports.y={x:-1,y:0};o.ports.output=out()},op:o=>{const x=o.listen(o.ports.x,true),y=o.listen(o.ports.y,true);o.addPort('read',{x:x+1,y});return o.listen(o.ports.read)}};
LIB.p={name:'push',init:o=>{o.ports.key={x:-2,y:0};o.ports.len={x:-1,y:0,clamp:{min:1}};o.ports.val={x:1,y:0}},op:o=>{const len=o.listen(o.ports.len,true),key=o.listen(o.ports.key,true);for(let i=0;i<len;i++)o.o.lock(o.x+i,o.y+1);o.ports.output={x:key%len,y:1,output:true};return o.listen(o.ports.val)}};
LIB.q={name:'query',init:o=>{o.ports.x={x:-3,y:0};o.ports.y={x:-2,y:0};o.ports.len={x:-1,y:0,clamp:{min:1}}},op:o=>{const len=o.listen(o.ports.len,true),x=o.listen(o.ports.x,true),y=o.listen(o.ports.y,true);for(let i=0;i<len;i++){const ip={x:x+i+1,y},op={x:i-len+1,y:1,output:true};o.addPort('in'+i,ip);o.addPort('out'+i,op);o.output(String(o.listen(ip)),op)}}};
LIB.r={name:'random',init:o=>{o.ports.a={x:-1,y:0};o.ports.b={x:1,y:0};o.ports.output=out({sensitive:true})},op:o=>{const a=o.listen(o.ports.a,true),b=o.listen(o.ports.b,true);if(a==b)return o.o.keyOf(a);if(a>b)return o.o.keyOf(parseInt(Math.random()*(a-b+1)+b));return o.o.keyOf(parseInt(Math.random()*(b-a+1)+a))}};
LIB.t={name:'track',init:o=>{o.ports.key={x:-2,y:0};o.ports.len={x:-1,y:0,clamp:{min:1}};o.ports.output=out()},op:o=>{const len=o.listen(o.ports.len,true),key=o.listen(o.ports.key,true);for(let i=0;i<len;i++)o.o.lock(o.x+i+1,o.y);o.ports.val={x:key%len+1,y:0};return o.listen(o.ports.val)}};
LIB.u={name:'uclid',init:o=>{o.ports.step={x:-1,y:0,clamp:{min:0}};o.ports.max={x:1,y:0,clamp:{min:1}};o.ports.output=out({bang:true})},op:o=>{const s=o.listen(o.ports.step,true),m=o.listen(o.ports.max,true);return(s*(o.o.f+m-1))%m+s>=m}};
LIB.v={name:'variable',init:o=>{o.ports.write={x:-1,y:0};o.ports.read={x:1,y:0}},op:o=>{const w=o.listen(o.ports.write),r=o.listen(o.ports.read);if(w==='.'&&r!=='.')o.addPort('output',{x:0,y:1,output:true});if(w!=='.'){o.o.variables[w]=r;return}return o.o.valueIn(r)}};
LIB.x={name:'write',init:o=>{o.ports.x={x:-2,y:0};o.ports.y={x:-1,y:0};o.ports.val={x:1,y:0}},op:o=>{const x=o.listen(o.ports.x,true),y=o.listen(o.ports.y,true)+1;o.addPort('output',{x,y,output:true});return o.listen(o.ports.val)}};
LIB.y={name:'jymper',op:o=>{const v=o.listen({x:-1,y:0});if(v!='Y'){let i=0;while(o.o.inBounds(o.x+i,o.y)){if(o.listen({x:++i,y:0})!=o.glyph)break}o.addPort('input',{x:-1,y:0});o.addPort('output',{x:i,y:0,output:true});return v}}};
LIB.z={name:'lerp',init:o=>{o.ports.rate={x:-1,y:0};o.ports.target={x:1,y:0};o.ports.output=out({sensitive:true,reader:true})},op:o=>{const r=o.listen(o.ports.rate,true),t=o.listen(o.ports.target,true),v=o.listen(o.ports.output,true);const m=v<=t-r?r:v>=t+r?-r:t-v;return o.o.keyOf(v+m)}};
for(let i=0;i<=9;i++)LIB[i]={name:'null',nul:true,run:()=>{}};
LIB['*']={name:'bang',special:true,draw:false,run:o=>{o.draw=false;o.erase()}};
LIB['#']={name:'comment',special:true,draw:false,op:o=>{for(let x=o.x+1;x<=o.o.w;x++){o.o.lock(x,o.y);if(o.o.glyphAt(x,o.y)===o.glyph)break}o.lockSelf()}};
const msgRun=(o,from)=>{let m='';for(let x=from;x<=36;x++){const g=o.o.glyphAt(o.x+x,o.y);o.o.lock(o.x+x,o.y);if(g==='.'||g==='')break;m+=g}return m};
LIB.$={name:'self',special:true,run:(o,force)=>{const m=msgRun(o,1);if(!o.hasNeighbor('*')&&!force)return;if(m==='')return;o.draw=false;IO.cmd(m)}};
const noteInit=o=>{o.ports.channel={x:1,y:0};o.ports.octave={x:2,y:0,clamp:{min:0,max:8}};o.ports.note={x:3,y:0};o.ports.velocity={x:4,y:0,default:'f',clamp:{min:0,max:16}};o.ports.length={x:5,y:0,default:'1',clamp:{min:0,max:32}}};
const noteOp=mono=>(o,force)=>{
 if(!o.hasNeighbor('*')&&!force)return;
 if(o.listen(o.ports.channel)==='.'||o.listen(o.ports.octave)==='.'||o.listen(o.ports.note)==='.')return;
 if(!isNaN(o.listen(o.ports.note)))return;
 const ch=o.listen(o.ports.channel,true);if(ch>15)return;
 IO.note(ch,o.listen(o.ports.octave,true),o.listen(o.ports.note),o.listen(o.ports.velocity,true),o.listen(o.ports.length,true),mono);
 o.draw=false;
};
LIB[':']={name:'midi',special:true,init:noteInit,op:noteOp(false)};
LIB['%']={name:'mono',special:true,init:noteInit,op:noteOp(true)};
LIB['!']={name:'cc',special:true,init:o=>{o.ports.channel={x:1,y:0};o.ports.knob={x:2,y:0,clamp:{min:0}};o.ports.value={x:3,y:0,clamp:{min:0}}},op:(o,force)=>{
 if(!o.hasNeighbor('*')&&!force)return;if(o.listen(o.ports.channel)==='.'||o.listen(o.ports.knob)==='.')return;
 const ch=o.listen(o.ports.channel,true);if(ch>15)return;IO.cc(ch,o.listen(o.ports.knob,true),Math.ceil(127*o.listen(o.ports.value,true)/35));o.draw=false}};
LIB['?']={name:'pb',special:true,init:o=>{o.ports.channel={x:1,y:0,clamp:{min:0,max:15}};o.ports.lsb={x:2,y:0,clamp:{min:0}};o.ports.msb={x:3,y:0,clamp:{min:0}}},op:(o,force)=>{
 if(!o.hasNeighbor('*')&&!force)return;if(o.listen(o.ports.channel)==='.'||o.listen(o.ports.lsb)==='.')return;
 IO.pb(o.listen(o.ports.channel,true),Math.ceil(127*o.listen(o.ports.lsb,true)/35),Math.ceil(127*o.listen(o.ports.msb,true)/35));o.draw=false}};
LIB['=']={name:'osc',special:true,init:o=>{o.ports.path={x:1,y:0}},op:(o,force)=>{msgRun(o,2);if(!o.hasNeighbor('*')&&!force)return;const p=o.listen(o.ports.path);if(!p||p==='.')return;o.draw=false;IO.net('OSC')}};
LIB[';']={name:'udp',special:true,op:(o,force)=>{msgRun(o,1);if(!o.hasNeighbor('*')&&!force)return;o.draw=false;IO.net('UDP')}};

const INFO={a:'additionne a et b',b:'différence entre a et b',c:'compteur : (frame ÷ rate) modulo mod',d:'bang toutes les rate × mod frames',e:"file vers l'est, bang au choc",f:'bang si a = b',g:"recopie les valeurs de droite, décalées de x,y",h:"fige l'opérande au sud",i:"incrémente l'opérande au sud (pas, modulo)",j:"recopie l'opérande au nord",k:'lit plusieurs variables',l:'sort la plus petite valeur',m:'multiplie a et b',n:'file vers le nord, bang au choc',o:'lit la case décalée de x,y',p:"écrit l'opérande dans une rangée (key, len)",q:'lit plusieurs cases décalées de x,y',r:'valeur au hasard entre a et b',s:'file vers le sud, bang au choc',t:'lit la valeur n° key parmi len',u:'bang en rythme euclidien (step sur max)',v:'écrit (à gauche) ou lit (à droite) une variable',w:"file vers l'ouest, bang au choc",x:'écrit une valeur décalée de x,y',y:"recopie l'opérande à l'ouest",z:'glisse vers la cible au pas rate','*':'bang : déclenche les voisins','#':'commentaire : fige la ligne',':':'note : canal, octave, note, vélocité, durée','%':'note mono : canal, octave, note, vélocité, durée','!':'CC MIDI : canal, knob, valeur','?':'pitch bend MIDI : canal, lsb, msb','$':'commande : bpm:140, play, stop','=':'OSC : indisponible dans le navigateur',';':'UDP : indisponible dans le navigateur'};

/* hauteurs : table de transposition d'Orca (majuscule = note, minuscule = dièse) */
const TRANS={A:'A0',a:'a0',B:'B0',C:'C0',c:'c0',D:'D0',d:'d0',E:'E0',F:'F0',f:'f0',G:'G0',g:'g0',H:'A0',h:'a0',I:'B0',J:'C1',j:'c1',K:'D1',k:'d1',L:'E1',M:'F1',m:'f1',N:'G1',n:'g1',O:'A1',o:'a1',P:'B1',Q:'C2',q:'c2',R:'D2',r:'d2',S:'E2',T:'F2',t:'f2',U:'G2',u:'g2',V:'A2',v:'a2',W:'B2',X:'C3',x:'c3',Y:'D3',y:'d3',Z:'E3',e:'F0',l:'F1',s:'F2',z:'F3',b:'C1',i:'C1',p:'C2',w:'C3'};
const N12=['C','c','D','d','E','F','f','G','g','A','a','B'];
const NNAME=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

/* =================== sorties : instruments du tracker + Web MIDI =================== */
let midiAcc=null,midiOut=null;
const IO={t:0,fd:.125,live:true,act:[],mono:{},mq:[],last:[],warned:{}};
function midiSend(d,t){if(!midiOut||!T.ac)return;const ts=performance.now()+(t-T.ac.currentTime)*1000;try{midiOut.send(d,Math.max(0,ts))}catch(e){}}
function noteOffNow(e,t){const i=IO.mq.findIndex(q=>q.e===e);if(i>=0){const q=IO.mq.splice(i,1)[0];midiSend(q.d,t)}}
function kill(e,t){if(e.v)e.v.release(t,true);if(e.m)noteOffNow(e,t);e.end=t}
IO.note=function(ch,oct,ng,vel,len,mono){
 if(!IO.live)return;const tr=TRANS[ng];if(!tr)return;
 const octave=clamp(oct+ +tr[1],0,8),pc=N12.indexOf(tr[0]),id=clamp(octave*12+pc+24,0,127),t=IO.t,dur=len>0?len*IO.fd:IO.fd*.2,C=cfg();
 if(mono){const e=IO.mono[ch];if(e&&e.end>t)kill(e,t)}
 else for(const e of IO.act)if(e.ch===ch&&e.id===id&&e.end>t)kill(e,t);
 const e={ch,id,end:t+dur,v:null,m:false};
 if(C.out!==1&&vel>0){try{e.v=T.mkVoice(T.getInst(C.map[ch]),clamp(id-12,0,119),Math.round(vel/16*255),t,ch%8);e.v.release(t+dur)}catch(err){}}
 if(C.out!==0&&midiOut){midiSend([0x90+ch,id,parseInt(vel/16*127)],t);e.m=true;IO.mq.push({t:t+dur,d:[0x80+ch,id,0],e})}
 IO.act.push(e);if(mono)IO.mono[ch]=e;
 IO.last.push(ch.toString(16)+':'+NNAME[id%12]+(Math.floor(id/12)-1));
};
IO.cc=function(ch,knob,val){if(IO.live&&cfg().out!==0)midiSend([0xB0+ch,64+knob,clamp(val,0,127)],IO.t)};
IO.pb=function(ch,lsb,msb){if(IO.live&&cfg().out!==0)midiSend([0xE0+ch,clamp(lsb,0,127),clamp(msb,0,127)],IO.t)};
IO.net=function(k){if(IO.live&&!IO.warned[k]){IO.warned[k]=1;toast(k+' INDISPONIBLE DANS LE NAVIGATEUR')}};
IO.cmd=function(m){if(!IO.live)return;const[c,a]=m.split(':'),n=c.replace(/\W/g,'').toLowerCase();
 if(n==='bpm'&&!isNaN(parseInt(a)))T.setBpm(parseInt(a));else if(n==='stop'&&run)run.stopReq=true};
function flushMidi(lim){for(let i=IO.mq.length-1;i>=0;i--){const q=IO.mq[i];if(lim==null||q.t<lim){IO.mq.splice(i,1);midiSend(q.d,lim==null?T.ac.currentTime:q.t)}}}

async function midiConnect(quiet){
 if(!navigator.requestMIDIAccess){if(!quiet)toast('MIDI NON GÉRÉ PAR CE NAVIGATEUR');return false}
 try{midiAcc=await navigator.requestMIDIAccess();midiAcc.onstatechange=()=>{pickSaved();draw()};pickSaved();return true}
 catch(e){if(!quiet)toast('ACCÈS MIDI REFUSÉ');return false}
}
const outs=()=>midiAcc?[...midiAcc.outputs.values()]:[];
function pickSaved(){const n=LS('tracker.orca.midi'),o=outs();midiOut=o.find(x=>x.name===n)||null}

/* =================== état, sauvegarde =================== */
const DEMO=['#.TRACKER.DE.POCHE.#','','.....4C8','....D4.8TCDEGAGED','.....:03.f2','','....3U8','......:12C'].join('\n');
let orca=new Orca(),from=null,ports=[],locks=[];
function cfg(){
 const P=T.P;if(!P.orca||!P.orca.g){const L=layout(),w=clamp(L.W?L.cols:32,20,64),h=clamp(L.H?L.rows:24,12,48);const o=new Orca().load(w,h,'');o.writeBlock(0,0,DEMO);P.orca={w,h,g:o.str()}}
 const C=P.orca;if(!Array.isArray(C.map)||C.map.length!==16)C.map=Array.from({length:16},(_,i)=>i);if(C.out==null)C.out=0;if(C.clk==null)C.clk=0;return C;
}
function sync(){if(from===T.P&&from.orca)return;const C=cfg();orca.load(C.w,C.h,C.g,0);from=T.P;undoS.length=0;cur={x:0,y:0,ax:0,ay:0};preview()}
let saveT=0;function save(){clearTimeout(saveT);saveT=setTimeout(()=>{const C=cfg();C.w=orca.w;C.h=orca.h;C.g=orca.str();T.dirty()},400)}
function findPorts(o){const a=[];for(const op of o.runtime){if(o.lockAt(op.x,op.y))continue;for(const p of op.getPorts()){const i=o.indexAt(p[0],p[1]);if(i>=0)a[i]=p}}return a}
function preview(){if(run)return;const c=new Orca().load(orca.w,orca.h,orca.str(),orca.f);IO.live=false;try{c.run()}catch(e){}IO.live=true;ports=findPorts(c);locks=c.locks}

/* =================== transport =================== */
let run=null;
function play(){T.initAudio();const ac=T.ac;if(!ac||run)return;sync();run={nextT:ac.currentTime+.05};if(cfg().clk&&midiOut)midiSend([0xFA],run.nextT);draw()}
function stop(){
 if(!run)return;const ac=T.ac,t=ac?ac.currentTime:0;run=null;
 IO.act.forEach(e=>{if(e.end>t&&e.v)e.v.release(t,true)});flushMidi();
 if(midiOut){if(cfg().clk)midiSend([0xFC],t);for(let c=0;c<16;c++)midiSend([0xB0+c,123,0],t)}
 IO.act=[];IO.mono={};IO.last=[];save();preview();draw();
}
function frame(t){
 IO.t=t;IO.fd=60/T.P.bpm/4;IO.live=true;IO.last=[];
 orca.run();
 if(cfg().clk&&midiOut)for(let k=0;k<6;k++)midiSend([0xF8],t+k*IO.fd/6);
 ports=findPorts(orca);locks=orca.locks;IO.act=IO.act.filter(e=>e.end>t-.5);
 lastNotes=IO.last.length?IO.last.join(' '):lastNotes;
 need=true;
}
let lastNotes='';
function sched(){
 if(!run||!T.ac)return;const ac=T.ac;
 if(from!==T.P){stop();return}
 if(run.nextT<ac.currentTime-.2)run.nextT=ac.currentTime+.02;
 while(run&&run.nextT<ac.currentTime+.06){frame(run.nextT);if(run.stopReq){stop();break}run.nextT+=60/T.P.bpm/4}
 if(run)flushMidi(ac.currentTime+.08);
 if(need)reqDraw();
}

/* =================== interface =================== */
const css=`
#orca{flex:1;display:flex;flex-direction:column;gap:6px;padding:0 8px 10px;min-height:0}
#orca[hidden]{display:none}
#oL{flex:1;display:flex;flex-direction:column;gap:5px;min-height:0;min-width:0}
#obar{display:flex;gap:5px;align-items:center}
#obar button{min-height:36px;min-width:36px;padding:0 8px;border:1px solid #2f3540;border-radius:8px;background:#12151b;color:var(--ink);font:700 12px 'JetBrains Mono',monospace}
#obar #opl{color:#46f27f;min-width:54px}#obar #opl.on{background:#46f27f;color:#04140d;border-color:#46f27f}
#obar #omd{color:var(--acc)}
#obv{min-width:30px;text-align:center;font-weight:700;color:var(--acc);font-size:13px}
#ofr{color:#5f6676;font-size:11px;flex:1;text-align:right;white-space:nowrap;overflow:hidden}
#omd,#ofs{display:none}
#ogw{flex:1;min-height:140px;position:relative;background:var(--scr);border:1px solid #1b1f27;border-radius:6px;overflow:hidden;touch-action:none}
#ocv{position:absolute;left:0;top:0}
#ost{display:flex;justify-content:space-between;gap:10px;font-size:11px;line-height:1.35;color:#8a91a0;min-height:2.7em}
#ost b{color:var(--acc)}#ost i{font-style:normal;color:#ffcf5c}#osr{text-align:right;flex:none;max-width:45%}
#okb{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:4px;touch-action:none}
#okb button{min-height:40px;border:0;border-radius:7px;background:var(--btn);color:#cfd3dc;font:700 15px 'JetBrains Mono',monospace;box-shadow:inset 0 -2px 0 #000;padding:0}
#okb .op{color:var(--acc)}#okb .io{color:#ffcf5c}#okb .fn{font-size:10px;color:#9aa1b0}#okb .w2{grid-column:span 2}
#okb .on{background:#e9edf5;color:#07080a}#okb .dn{background:var(--btn2);transform:translateY(1px)}
#box .oc2{display:grid;grid-template-columns:auto 1fr auto auto auto;gap:4px 8px;align-items:center}
#box .oc2 button{min-height:36px;padding:0 12px}#box .sel{outline:2px solid var(--acc)}
@media (orientation:landscape){
 body.oc #top{display:none}
 body.oc #orca{flex-direction:row;padding:6px 8px}
 body.oc #omd,body.oc #ofs{display:inline-block}
 #okb{width:min(44%,440px);grid-auto-rows:minmax(0,1fr);align-content:stretch}
 #okb button{min-height:0;font-size:13px}
}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const root=document.createElement('div');root.id='orca';root.hidden=true;
root.innerHTML='<div id="oL"><div id="obar"><button id="omd">ORCA</button><button id="opl">▶ PLAY</button><button id="obm" aria-label="tempo moins">−</button><span id="obv"></span><button id="obp" aria-label="tempo plus">+</button><span id="ofr"></span><button id="ofs" aria-label="plein écran">⛶</button><button id="oin">INS</button><button id="ome" aria-label="menu">⋯</button><button id="ohl" aria-label="aide">?</button></div><div id="ogw"><canvas id="ocv"></canvas></div><div id="ost"><span id="osl"></span><span id="osr"></span></div></div><div id="okb"></div>';
($('#seq')||document.body.lastChild).after(root);
const gw=$('#ogw'),cv=$('#ocv'),cx=cv.getContext('2d');

let fz=clamp(+(LS('tracker.orca.fz')||17),10,30),cur={x:0,y:0,ax:0,ay:0},selMode=false,caps=true,adv=1,clip=null,need=true,ox=0,oy=0;
const undoS=[];
const rect=()=>({x0:Math.min(cur.x,cur.ax),y0:Math.min(cur.y,cur.ay),x1:Math.max(cur.x,cur.ax),y1:Math.max(cur.y,cur.ay)});
const inRect=(x,y)=>{const R=rect();return x>=R.x0&&x<=R.x1&&y>=R.y0&&y<=R.y1};

let L0={};
function layout(){const W=gw.clientWidth,H=gw.clientHeight,cw=Math.ceil(fz*.68),chh=Math.ceil(fz*1.28);return{W,H,cw,ch:chh,cols:Math.max(1,Math.floor((W-4)/cw)),rows:Math.max(1,Math.floor((H-4)/chh))}}
function follow(L){L=L||layout();if(cur.x<ox)ox=cur.x;if(cur.x>=ox+L.cols)ox=cur.x-L.cols+1;if(cur.y<oy)oy=cur.y;if(cur.y>=oy+L.rows)oy=cur.y-L.rows+1;ox=clamp(ox,0,Math.max(0,orca.w-L.cols));oy=clamp(oy,0,Math.max(0,orca.h-L.rows))}
let rq=0;function reqDraw(){need=true;if(!rq)rq=requestAnimationFrame(()=>{rq=0;draw()})}
const COL={bg:'#0c0e12',out:'#07080a',acc:'#3df2b0',hi:'#e9edf5',ink:'#cfd5df',lock:'#6b7280',dot:'#252a33',mark:'#4a505c',sel:'#ffcf5c',dark:'#07080a'};
function draw(){
 need=false;if(root.hidden)return;
 const L=layout(),dpr=window.devicePixelRatio||1;
 if(L.W!==L0.W||L.H!==L0.H||dpr!==L0.dpr){cv.width=Math.round(L.W*dpr);cv.height=Math.round(L.H*dpr);cv.style.width=L.W+'px';cv.style.height=L.H+'px'}L0={W:L.W,H:L.H,dpr};
 follow(L);
 cx.setTransform(dpr,0,0,dpr,0,0);cx.fillStyle=COL.out;cx.fillRect(0,0,L.W,L.H);
 const gx=Math.min(L.cols,orca.w),gy=Math.min(L.rows,orca.h);
 cx.fillStyle=COL.bg;cx.fillRect(2,2,gx*L.cw,gy*L.ch);
 cx.font='700 '+fz+'px "JetBrains Mono",ui-monospace,monospace';cx.textAlign='center';cx.textBaseline='middle';
 const sg=orca.glyphAt(cur.x,cur.y);
 for(let vy=0;vy<gy;vy++)for(let vx=0;vx<gx;vx++){
  const x=ox+vx,y=oy+vy,i=x+orca.w*y,g=orca.g[i],px=2+vx*L.cw,py=2+vy*L.ch;
  let bg=null,fg=COL.ink,txt=g;const lk=locks[i]===true,p=ports[i];
  if(inRect(x,y)){bg=COL.sel;fg=COL.dark;if(g==='.'&&x===cur.x&&y===cur.y)txt=run?'@':'~'}
  else if(sg===g&&!lk&&g!=='.'){fg=COL.sel}
  else if(g==='*'&&!lk){fg='#ffffff'}
  else if(p){const ty=p[2];if(ty===0){bg=COL.acc;fg=COL.dark}else if(ty===1)fg=COL.acc;else if(ty===2)fg=COL.hi;else{bg=COL.hi;fg=COL.dark}}
  else if(lk)fg=COL.lock;
  if(txt==='.'&&!bg){if(x%8===0&&y%8===0){fg=COL.mark;txt='+'}else fg=COL.dot}
  if(bg){cx.fillStyle=bg;cx.fillRect(px,py,L.cw-1,L.ch-1)}
  cx.fillStyle=fg;cx.fillText(txt,px+L.cw/2,py+L.ch/2+1);
 }
 if(orca.w>L.cols||orca.h>L.rows){cx.fillStyle='#5f6676';cx.font='500 10px "JetBrains Mono",monospace';cx.textAlign='right';cx.fillText(ox+','+oy+' / '+orca.w+'×'+orca.h,L.W-4,L.H-7)}
 status();
}
function describe(x,y){
 const g=orca.glyphAt(x,y),p=ports[orca.indexAt(x,y)];
 if(p&&p[2]!==0)return'<i>'+T.esc(p[3])+'</i>'+(g!=='.'?' = '+T.esc(g)+' ('+orca.valueOf(g)+')':'');
 if(g!=='.'&&LIB[g.toLowerCase()]){const k=g.toLowerCase(),D=LIB[k];const act=D.special||g===g.toUpperCase();const ch=(g===':'||g==='%')?chanAt(x,y):null;if(ch!=null)return'<b>'+T.esc(g)+' '+D.name+'</b> CH '+ch.toString(16).toUpperCase()+' → '+T.esc(T.instName(cfg().map[ch]))+' · INS pour l\'éditer';return'<b>'+T.esc(g)+' '+D.name+'</b> '+T.esc(INFO[k]||'')+(act||D.special?'':' · minuscule : seulement sur bang')}
 if(g!=='.')return T.esc(g)+' = '+orca.valueOf(g);
 return'vide';
}
function status(){
 const R=rect(),w=R.x1-R.x0+1,h=R.y1-R.y0+1,C=cfg();
 $('#osl').innerHTML=cur.x+','+cur.y+'  '+describe(cur.x,cur.y);
 const o=C.out===0?'SONS':C.out===1?'MIDI':'SONS+MIDI',m=C.out!==0?(midiOut?midiOut.name:'aucun port'):'';
 $('#osr').innerHTML=(msg?'<b>'+T.esc(msg)+'</b><br>':'')+(w*h>1?'<i>SÉL '+w+'×'+h+'</i> ':'')+(selMode?'<i>MODE SÉL</i> ':'')+o+(m?' · '+T.esc(m.slice(0,18)):'')+(run&&lastNotes?'<br>♪ '+T.esc(lastNotes):'');
 $('#obv').textContent=T.P.bpm;$('#ofr').textContent='f '+orca.f;
 const pl=$('#opl');pl.classList.toggle('on',!!run);pl.textContent=run?'■ STOP':'▶ PLAY';
 const b=$('#bpm');if(b){b._h=null;b.innerHTML=(run?'<span style="color:#46f27f">▶ ORCA</span>':'■ STOP')+'<br>'+T.P.bpm+' BPM'}
 kbState();
}
let msg='',msgT=0;function toast(s){msg=s;clearTimeout(msgT);msgT=setTimeout(()=>{msg='';reqDraw()},1800);reqDraw()}

/* ---------- édition ---------- */
function snap(){undoS.push({w:orca.w,h:orca.h,s:orca.str()});if(undoS.length>60)undoS.shift()}
function changed(){save();preview();reqDraw()}
function undo(){const u=undoS.pop();if(!u){toast('RIEN À ANNULER');return}orca.load(u.w,u.h,u.s,orca.f);cur.x=clamp(cur.x,0,u.w-1);cur.y=clamp(cur.y,0,u.h-1);collapse();toast('ANNULÉ');changed()}
function collapse(){cur.ax=cur.x;cur.ay=cur.y}
function mv(dx,dy,extend){cur.x=clamp(cur.x+dx,0,orca.w-1);cur.y=clamp(cur.y+dy,0,orca.h-1);if(!(extend||selMode))collapse();reqDraw()}
function typeG(g){if(!orca.isAllowed(g))return;snap();const R=rect();cur.x=R.x0;cur.y=R.y0;collapse();orca.write(cur.x,cur.y,g);if(adv===1)mv(1,0);else if(adv===2)mv(0,1);changed()}
function erase(){snap();const R=rect();if(R.x0===R.x1&&R.y0===R.y1&&adv&&orca.glyphAt(cur.x,cur.y)==='.'){mv(adv===1?-1:0,adv===2?-1:0)}const Q=rect();for(let y=Q.y0;y<=Q.y1;y++)for(let x=Q.x0;x<=Q.x1;x++)orca.write(x,y,'.');changed()}
function copy(cutIt){const R=rect();clip=orca.getBlock(R.x0,R.y0,R.x1-R.x0+1,R.y1-R.y0+1);try{navigator.clipboard&&navigator.clipboard.writeText(clip).catch(()=>{})}catch(e){}if(cutIt){snap();for(let y=R.y0;y<=R.y1;y++)for(let x=R.x0;x<=R.x1;x++)orca.write(x,y,'.');changed();toast('COUPÉ')}else toast('COPIÉ')}
function pasteText(t){if(!t){toast('PRESSE-PAPIERS VIDE');return}snap();t=t.replace(/\r/g,'').replace(/\n+$/,'');const R=rect(),lines=t.split('\n');orca.writeBlock(R.x0,R.y0,t);cur.x=R.x0;cur.y=R.y0;cur.ax=clamp(R.x0+Math.max(...lines.map(l=>l.length))-1,0,orca.w-1);cur.ay=clamp(R.y0+lines.length-1,0,orca.h-1);changed();toast('COLLÉ')}
function paste(){if(clip!=null){pasteText(clip);return}try{navigator.clipboard.readText().then(pasteText,()=>toast('PRESSE-PAPIERS VIDE'))}catch(e){toast('PRESSE-PAPIERS VIDE')}}
function resize(w,h){snap();const o=new Orca().load(w,h,'');o.writeBlock(0,0,orca.getBlock(0,0,Math.min(w,orca.w),Math.min(h,orca.h)));orca.load(w,h,o.str(),orca.f);cur.x=clamp(cur.x,0,w-1);cur.y=clamp(cur.y,0,h-1);collapse();changed()}

/* ---------- clavier à l'écran ---------- */
const ROWS=[['1','2','3','4','5','6','7','8','9','0'],['q','w','e','r','t','y','u','i','o','p'],['a','s','d','f','g','h','j','k','l','*'],['SH','z','x','c','v','b','n','m','UP','BS'],[':','%','!','?','#','$','SEL','LT','DN','RT'],['UNDO','COPY','CUT','PASTE','ADV']];
const LBL={SH:'⇧',BS:'⌫',UP:'▲',DN:'▼',LT:'◀',RT:'▶',SEL:'SÉL',UNDO:'↶ ANNUL',COPY:'COPIER',CUT:'COUPER',PASTE:'COLLER',ADV:'→'};
const REP={UP:1,DN:1,LT:1,RT:1,BS:1};
$('#okb').innerHTML=ROWS.map(r=>r.map(k=>{const sp=k.length>1,cls=sp?(r.length===5?'fn w2':'fn'):/[a-z]/.test(k)?'op':/[0-9]/.test(k)?'':'io';return'<button data-k="'+k+'" class="'+cls+'">'+(sp?LBL[k]:k)+'</button>'}).join('')).join('');
function kbState(){
 document.querySelectorAll('#okb [data-k]').forEach(b=>{const k=b.dataset.k;if(/^[a-z]$/.test(k))b.textContent=caps?k.toUpperCase():k;
  if(k==='SH'){b.classList.toggle('on',caps);b.textContent=caps?'ABC':'abc'}
  if(k==='SEL')b.classList.toggle('on',selMode);
  if(k==='ADV')b.textContent=adv===1?'AVANCE →':adv===2?'AVANCE ↓':'AVANCE ·'});
}
function key(k){
 if(k.length===1){typeG(/[a-z]/.test(k)&&caps?k.toUpperCase():k);return}
 switch(k){
  case'SH':caps=!caps;break;case'BS':erase();break;case'SEL':selMode=!selMode;if(!selMode)collapse();break;
  case'UP':mv(0,-1);break;case'DN':mv(0,1);break;case'LT':mv(-1,0);break;case'RT':mv(1,0);break;
  case'UNDO':undo();break;case'COPY':copy(false);break;case'CUT':copy(true);break;case'PASTE':paste();break;
  case'ADV':adv=(adv+1)%3;break;
 }
 reqDraw();
}
let hold=0,holdB=null;
const unhold=()=>{clearTimeout(hold);clearInterval(hold);hold=0;if(holdB){holdB.classList.remove('dn');holdB=null}};
$('#okb').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-k]');if(!b)return;e.preventDefault();unhold();T.vib(6);T.initAudio();b.classList.add('dn');holdB=b;const k=b.dataset.k;key(k);if(REP[k])hold=setTimeout(()=>{hold=setInterval(()=>key(k),70)},350)});
['pointerup','pointercancel','pointerleave'].forEach(ev=>$('#okb').addEventListener(ev,unhold));

/* ---------- grille tactile : tap = curseur, glisser = sélection, pincer = zoom ---------- */
const pts=new Map();let drag=false,pinch=null;
function cellAt(e){const r=cv.getBoundingClientRect(),L=layout(),x=ox+Math.floor((e.clientX-r.left-2)/L.cw),y=oy+Math.floor((e.clientY-r.top-2)/L.ch);return orca.inBounds(x,y)?{x,y}:null}
const dist=()=>{const a=[...pts.values()];return Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)};
gw.addEventListener('pointerdown',e=>{e.preventDefault();pts.set(e.pointerId,{x:e.clientX,y:e.clientY});try{gw.setPointerCapture(e.pointerId)}catch(_){}
 if(pts.size===2){drag=false;pinch={d:dist(),fz};return}
 const c=cellAt(e);if(!c)return;cur.x=c.x;cur.y=c.y;if(!selMode)collapse();drag=true;reqDraw()});
gw.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch&&pts.size===2){const n=clamp(Math.round(pinch.fz*dist()/Math.max(1,pinch.d)),10,30);if(n!==fz){fz=n;LS('tracker.orca.fz',fz);reqDraw()}return}
 if(drag){const c=cellAt(e);if(c&&(c.x!==cur.x||c.y!==cur.y)){cur.x=c.x;cur.y=c.y;reqDraw()}}});
const pUp=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(!pts.size)drag=false};
['pointerup','pointercancel'].forEach(ev=>gw.addEventListener(ev,pUp));

/* ---------- clavier physique (Bluetooth / USB) ---------- */
addEventListener('keydown',e=>{
 if(T.mode!=='orca'||root.hidden)return;const m=$('#mod');if(m&&m.classList.contains('on'))return;
 const k=e.key,ctl=e.ctrlKey||e.metaKey;
 if(ctl){const l=k.toLowerCase();if(l==='c')copy(false);else if(l==='x')copy(true);else if(l==='v')paste();else if(l==='z')undo();else if(l==='a'){cur.ax=0;cur.ay=0;cur.x=orca.w-1;cur.y=orca.h-1;reqDraw()}else return;e.preventDefault();return}
 const A={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[k];
 if(A){e.preventDefault();const n=e.altKey?8:1;mv(A[0]*n,A[1]*n,e.shiftKey);return}
 if(k===' '){e.preventDefault();if(!e.repeat)run?stop():play();return}
 if(k==='Backspace'||k==='Delete'){e.preventDefault();erase();return}
 if(k==='Escape'){collapse();selMode=false;reqDraw();return}
 if(k.length===1&&orca.isAllowed(k)){e.preventDefault();typeG(k)}
});

/* ---------- barre ---------- */
$('#opl').addEventListener('click',()=>{run?stop():play()});
const bpmD=d=>{T.setBpm(T.P.bpm+d);reqDraw()};
$('#obm').addEventListener('click',()=>bpmD(-1));$('#obp').addEventListener('click',()=>bpmD(1));
$('#omd').addEventListener('click',()=>T.nextMode());$('#ofs').addEventListener('click',()=>T.goFull());
$('#ohl').addEventListener('click',help);
/* canal du : ou % sous le curseur (le curseur peut être sur l'opérateur ou une de ses cases) */
function chanAt(x,y){for(let k=0;k<=5;k++){const g=orca.glyphAt(x-k,y);if(g===':'||g==='%'){const c=orca.glyphAt(x-k+1,y);if(c===''||c==='.')return 0;const v=orca.valueOf(c);return v>=0&&v<16?v:null}}return null}
$('#oin').addEventListener('click',()=>{const ch=chanAt(cur.x,cur.y);if(ch==null){chanMenu();return}T.editIns(cfg().map[ch])});$('#ome').addEventListener('click',menu);
let lastTap=0;$('#ost').addEventListener('click',()=>{if(!document.body.classList.contains('imm'))return;const n=performance.now();if(n-lastTap<350){lastTap=0;T.immMenu()}else lastTap=n});

/* ---------- menus ---------- */
const box=()=>$('#box');
function menu(){
 const C=cfg(),o=['SONS DU TRACKER','MIDI','LES DEUX'];
 T.openMod('<h2>Orca</h2>'+
  '<p>Sortie des opérateurs <b>:</b> et <b>%</b></p><div class="row">'+o.map((l,i)=>'<button data-out="'+i+'" class="'+(C.out===i?'p':'')+'">'+l+'</button>').join('')+'</div>'+
  '<p>Port MIDI : '+(midiOut?'<b>'+T.esc(midiOut.name)+'</b>':'aucun')+'</p><div class="row" id="omp"><button id="omc">'+(midiAcc?'Actualiser les ports':'Connecter le MIDI')+'</button>'+outs().map((p,i)=>'<button data-mo="'+i+'" class="'+(p===midiOut?'p':'')+'">'+T.esc(p.name)+'</button>').join('')+'<button data-mo="-1">Aucun</button></div>'+
  '<div class="row"><button id="ock" class="'+(C.clk?'p':'')+'">Horloge MIDI : '+(C.clk?'OUI':'NON')+'</button><button id="ocm">Canaux → instruments</button></div>'+
  '<p>Grille '+orca.w+' × '+orca.h+' · zoom '+fz+'</p><div class="row"><button data-gr="-4,0">Largeur −</button><button data-gr="4,0">Largeur +</button><button data-gr="0,-4">Hauteur −</button><button data-gr="0,4">Hauteur +</button><button data-z="-1">Zoom −</button><button data-z="1">Zoom +</button></div>'+
  '<div class="row"><button id="oex">Exporter / importer</button><button id="odm">Exemple</button><button id="ocl">Tout effacer</button><button id="ohp">Aide</button><button data-x>Fermer</button></div>');
 const b=box();
 b.querySelectorAll('[data-out]').forEach(x=>x.onclick=()=>{C.out=+x.dataset.out;T.dirty();if(C.out&&!midiAcc)midiConnect().then(menu);else menu();reqDraw()});
 $('#omc').onclick=()=>midiConnect().then(menu);
 b.querySelectorAll('[data-mo]').forEach(x=>x.onclick=()=>{const i=+x.dataset.mo;midiOut=i<0?null:outs()[i];LS('tracker.orca.midi',midiOut?midiOut.name:'');menu();reqDraw()});
 $('#ock').onclick=()=>{C.clk=C.clk?0:1;T.dirty();menu()};
 $('#ocm').onclick=chanMenu;
 b.querySelectorAll('[data-gr]').forEach(x=>x.onclick=()=>{const[a,c]=x.dataset.gr.split(',').map(Number);resize(clamp(orca.w+a,8,96),clamp(orca.h+c,8,64));menu()});
 b.querySelectorAll('[data-z]').forEach(x=>x.onclick=()=>{fz=clamp(fz+ +x.dataset.z,10,30);LS('tracker.orca.fz',fz);reqDraw();menu()});
 $('#oex').onclick=ioMenu;$('#ohp').onclick=help;
 $('#odm').onclick=()=>{T.closeMod();snap();orca.load(orca.w,orca.h,'',orca.f);orca.writeBlock(0,0,DEMO);cur={x:0,y:0,ax:0,ay:0};changed()};
 $('#ocl').onclick=()=>{T.closeMod();snap();orca.load(orca.w,orca.h,'',0);cur={x:0,y:0,ax:0,ay:0};changed();toast('GRILLE EFFACÉE · ↶ POUR ANNULER')};
}
function chanMenu(){
 const C=cfg();
 T.openMod('<h2>Canaux → instruments</h2><p>Le canal d\'un opérateur <b>:</b> choisit l\'instrument du tracker qui joue la note (piste de mixage = canal modulo 8). ✎ ouvre l\'éditeur de l\'instrument.</p><div class="oc2">'+
  C.map.map((id,ch)=>'<span>CH '+ch.toString(16).toUpperCase()+'</span><b>'+T.esc(T.instName(id))+'</b><button data-cm="'+ch+'" data-d="-1">−</button><button data-cm="'+ch+'" data-d="1">+</button><button data-ce="'+ch+'">✎</button>').join('')+
  '</div><div class="row"><button id="ocr">Par défaut (CH n → INS n)</button><button id="obk">Retour</button><button data-x>Fermer</button></div>');
 box().querySelectorAll('[data-cm]').forEach(x=>x.onclick=()=>{const ch=+x.dataset.cm;C.map[ch]=(C.map[ch]+ +x.dataset.d+128)%128;T.dirty();const s=box().scrollTop;chanMenu();box().scrollTop=s});
 box().querySelectorAll('[data-ce]').forEach(x=>x.onclick=()=>{T.closeMod();T.editIns(C.map[+x.dataset.ce])});
 $('#ocr').onclick=()=>{C.map=Array.from({length:16},(_,i)=>i);T.dirty();chanMenu()};$('#obk').onclick=menu;
}
function ioMenu(){
 T.openMod('<h2>Exporter / importer</h2><p>Le texte de la grille, au format .orca : copie-le, ou colle un patch Orca et importe-le.</p><textarea id="otx" spellcheck="false">'+T.esc(orca.getBlock(0,0,orca.w,orca.h))+'</textarea><div class="row"><button class="p" id="oim">Importer ce texte</button><button id="ocp">Copier</button><button id="odl">Télécharger .orca</button><button id="obk">Retour</button></div>');
 $('#oim').onclick=()=>{const t=$('#otx').value.replace(/\r/g,'').replace(/\n+$/,'');const lines=t.split('\n');const w=clamp(Math.max(...lines.map(l=>l.length)),8,96),h=clamp(lines.length,8,64);snap();const o=new Orca().load(w,h,'');o.writeBlock(0,0,t);orca.load(w,h,o.str(),0);cur={x:0,y:0,ax:0,ay:0};T.closeMod();changed();toast('IMPORTÉ '+w+'×'+h)};
 $('#ocp').onclick=()=>{try{navigator.clipboard.writeText($('#otx').value).then(()=>toast('COPIÉ'))}catch(e){}};
 $('#odl').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([orca.getBlock(0,0,orca.w,orca.h)+'\n'],{type:'text/plain'}));a.download='tracker.orca';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
 $('#obk').onclick=menu;
}
function help(){
 const ops='abcdefghijklmnopqrstuvwxyz'.split('').map(k=>'<dt>'+k.toUpperCase()+' '+LIB[k].name+'</dt><dd>'+T.esc(INFO[k])+'</dd>').join('');
 const sp=['*','#',':','%','!','?','$','=',';'].map(k=>'<dt>'+T.esc(k)+' '+LIB[k].name+'</dt><dd>'+T.esc(INFO[k])+'</dd>').join('');
 T.openMod(`<h2>Orca (d'après Hundred Rabbits)</h2><dl>
<dt>Principe</dt><dd>Chaque lettre est un opérateur. La grille avance d'une frame par double-croche (4 par temps, au tempo du projet). Les valeurs vont de 0-9 puis a-z (0 à 35). En majuscule, un opérateur tourne à chaque frame ; en minuscule, seulement quand un bang (*) le touche.</dd>
<dt>Jouer une note</dt><dd><b>:03C</b> + un bang à côté : canal 0, octave 3, note C. Vélocité (0-g) et durée (en frames) en 4e et 5e case. Minuscule = dièse (c = C#). Le canal choisit l'instrument du tracker (menu ⋯ → Canaux).</dd>
<dt>Couleurs</dt><dd>Vert plein : opérateur. Texte vert : entrées à gauche/haut. Blanc : entrées à droite. Blanc plein : sortie. Gris : case verrouillée.</dd>
<dt>Tactile</dt><dd>Tap : curseur. Glisser : sélection. Pincer : zoom. SÉL : les flèches étendent la sélection. AVANCE : le curseur avance après chaque frappe (→, ↓ ou pas).</dd>
<dt>Clavier physique</dt><dd>Taper écrit, espace lance/arrête, Maj+flèches sélectionne, Alt+flèches saute de 8, Ctrl+C/X/V/Z/A.</dd>
<dt>Instruments</dt><dd>Bouton INS : ouvre l'éditeur de l'instrument joué par le : sous le curseur (sinon la liste des canaux, avec ✎ pour chacun). POL, INS, MOD et TBL comme dans le tracker, et Orca continue de jouer. PLAY lance/arrête Orca, EDIT+PLAY écoute l'instrument, le bouton ◀ ORCA en haut revient à la grille.</dd>
<dt>MIDI</dt><dd>Menu ⋯ : sortie MIDI (câble USB-C vers la MPC, le Bluebox…), horloge MIDI 24 ppqn, CC (!) et pitch bend (?) en MIDI seulement.</dd>
</dl><h2>Opérateurs</h2><dl>${ops}${sp}</dl><div class="row"><button data-x>Fermer</button></div>`);
}

/* =================== branchement au tracker =================== */
function show(on){root.hidden=!on;if(on){sync();if(LS('tracker.orca.midi')&&!midiAcc)midiConnect(true).then(()=>reqDraw());preview()}else stop();reqDraw()}
window.ORCA={toggle:()=>{run?stop():play()},playing:()=>!!run,show,stop:()=>stop(),sched,draw:reqDraw,help,engine:()=>orca,Orca,LIB,TRANS};
try{if(LS('tracker.mode')==='orca')T.setMode('orca')}catch(e){}
})();
