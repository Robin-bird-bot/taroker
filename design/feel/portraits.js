// ================= WHO SITS AT THE TABLE =================
// every player is one of the 22 Tarot characters, in one of six colours. Two pictures each: a square one for menus and a table portrait without a border for the game itself. Both wear the player's colour; at the table a player can choose the colours of the card instead
// the sheets hold a character in every column; rows of the square one: as on the card, blue, red, yellow, green, purple, gray. The table one has four rows for each of those: body, head and two rows of loose parts
const COATS=[['Blue','#5b9bff'],['Red','#ff5648'],['Yellow','#f2b632'],['Green','#63c83e'],['Purple','#a583ff'],['Gray','#cfcfd8']],coatRow=c=>COATS.findIndex(x=>x[1]===c)+1;
// the Reaper is nobody's character: Death in black, number 22, with a colour and two pictures of his own. He only sits down in a Warot tournament
const RC='#a9a2bd',REAPER=22,emOf=f=>f===REAPER?13:f;
// a player: name, colour, way of playing (computer), character, card colours at the table, character chosen by hand, name typed by hand
// computer players are called after their Tarot, without "The". Whoever nobody has chosen a character for gets a new one every time a table is set
const COAT0=[2,3,0,1],SHORT=n=>by(n).name.replace(/^The /,'').replace(/^High | of Fortune$/g,''),poss=n=>n==='Lovers'?n+'’':n+'’s';
const PL=COAT0.map((c,i)=>['',COATS[c][1],[0,2,1,1][i],i===3?1:0,0,i===3?1:0,'']);
const callThem=()=>PL.forEach((p,i)=>p[0]=i===3?'You':p[6]||SHORT(p[3])),anyFace=not=>{const l=Array.from({length:22},(_,n)=>n).filter(n=>!not.includes(n));return l[Math.random()*l.length|0]};
const rollBots=(all=true)=>{for(let i=0;i<3;i++){const o=PL.filter((p,j)=>j!==i&&(j===3||p[5]||j<i)).map(p=>p[3]);if(!PL[i][5]&&(all||o.includes(PL[i][3])))PL[i][3]=anyFace(o)}callThem()};
const resetPeople=()=>{PL.forEach((p,i)=>{p[1]=COATS[COAT0[i]][1];p[3]=1;p[4]=0;p[5]=i===3?1:0;p[6]=''});rollBots()};
try{const l=JSON.parse(localStorage.getItem('people3')||'0');if(l?.length===4&&new Set(l.map(x=>x[1])).size===4&&l.every(x=>x[0]>=0&&x[0]<22&&COATS[x[1]]))l.forEach(([f,c,o,k,n],i)=>{Object.assign(PL[i],{1:COATS[c][1],3:f,4:+!!o,5:+!!k,6:String(n||'').slice(0,12)})})}catch{}rollBots();
const keepPeople=()=>{callThem();try{localStorage.setItem('people3',JSON.stringify(PL.map(p=>[p[3],coatRow(p[1])-1,p[4],p[5],p[6]])))}catch{}};
// Warot: who sits across from you. Somebody new in a new colour every game, or the friend at your table (FOEIS)
const FOE={n:'',c:'',f:0};let ASH='',FOEIS=null;function newFoe(who){const o=who||(()=>{const c=COATS.map(x=>x[1]).filter(c=>c!==PL[3][1]&&c!==FOE.c),f=anyFace([PL[3][3],FOE.f]);return{n:SHORT(f),c:c[Math.random()*c.length|0],f}})();Object.assign(FOE,{n:o.n,c:o.c,f:o.f});ASH=FOE.n;document.documentElement.style.setProperty('--foe',FOE.c);return FOE}newFoe();
const charOf=(c,f)=>f??PL.find(p=>p[1]===c)?.[3]??0,coatPos=(c,f)=>`background-position:${charOf(c,f)/21*100}% ${Math.max(0,coatRow(c))/6*100}%`;
const pic=(c,f)=>f===REAPER?`<i class="sqp rp" style="--bc:${c}"></i>`:`<i class="sqp" style="--bc:${c};${coatPos(c,f)}"></i>`,tableRow=(c,f)=>PL.find(p=>p[1]===c&&(f==null||p[3]===f))?.[4]?0:Math.max(0,coatRow(c)),folk=(c,f,i=0,h=0)=>f===REAPER?`<i class="folk rp" data-e="13" style="--bc:${c};${h?`--ce:${Math.max(1,Math.round(h*U/88*devicePixelRatio)/devicePixelRatio)}px;`:''}--w:${-i*1.13}s"><i></i><i></i><i></i><i></i></i>`:`<i class="folk" data-e="${charOf(c,f)}" style="--bc:${c};${h?`--ce:${Math.max(1,Math.round(h*U/88*devicePixelRatio)/devicePixelRatio)}px;`:''}--x:${charOf(c,f)/21*100}%;--r:${tableRow(c,f)*4};--w:${-i*1.13}s"><i></i><i></i><i></i><i></i></i>`;   // a still body, the head, and up to two loose parts
// in the picker: do you sit at the table in your own colour or in the colours of the card?
const ownPick=p=>`<div class="seg coatp">${['Player Color','Card Colors'].map((t,k)=>`<button data-own="${k}" class="${p[4]===k?'on':''}">${t}</button>`).join('')}</div>`;
// on an upright phone it goes to the side with more room; otherwise left, because the name and score are on the right
// ---- somebody plays a hand: they lean in to lay it down, and their own little picture pops up beside them and rises.
// who: a seat in Taroker, or nothing for the other player in Warot. The seats are drawn again all the time, so the element is looked up for every step
const EMBIMG=new Image();EMBIMG.src='EMBLEM_SRC';
const EMSIDE='lrllllrrlllllrrlrrllll',EMWAY={0:'hop',6:'beat',16:'zag',17:'blink',19:'beat',20:'hop'};
function emote(who){if(!fxLevel()||!document.querySelector)return;const at_=who==null?'#foe .pic.at':`.seat[data-p="${who}"] .pic.at`,el=$(at_),fk=el&&$('.folk',el);if(!fk)return;
  const n=+fk.dataset.e,dp=devicePixelRatio,ce=parseFloat(getComputedStyle(fk).getPropertyValue('--ce'))||1,S=Math.max(1,Math.round(ce*1.5*dp))/dp,W=21*S,r=el.getBoundingClientRect(),o=stage.getBoundingClientRect(),x0=r.left-o.left+r.width*(MODE!=='port'?.04:EMSIDE[n]==='l'?.1:.9),y0=r.top-o.top+r.height*.8,y1=Math.max(r.top-o.top-r.height*.1,2)+W/2,way=EMWAY[n]||'sway',t0=performance.now(),LEAN=[1,3,5,6,6,5,3,1,0],N=29,px=v=>Math.round(v*dp)/dp;
  const e=document.createElement('i');e.className='emb';e.style.backgroundPosition=`${n/21*100}% 0`;const bits=Array.from({length:7},(_,i)=>{const b=document.createElement('i');b.className='embit';b.style.cssText=`width:${S*(i%3?1:2)}px;height:${S*(i%3?1:2)}px;background:${i%2?'#fbf1de':getComputedStyle(el.closest('.seat')||el).getPropertyValue('--c')||'#fbf1de'}`;stage.append(b);return[b,(i-3)*3.1+(i%2?2:-1),1.1+i*37%11/14,9+i*5%9]});stage.append(e);let was=-1;
  const end=()=>{e.remove();bits.forEach(b=>b[0].remove());$(at_)?.style.removeProperty('--ln')};
  (function go(){const k=Math.floor((performance.now()-t0)*FEEL.speed/62);if(k>=N||!stage.isConnected)return end();requestAnimationFrame(go);$(at_)?.style.setProperty('--ln',`${(LEAN[k]||0)*ce}px`);if(k===was)return;was=k;
    const j=k-3;if(j<0){e.style.opacity=0;return bits.forEach(b=>b[0].style.opacity=0)}
    const q=j/(N-4),up=1-(1-q)**1.3,big=j===0?.4:j===1?.75:j===2?1.2:way==='beat'&&j%8<3?1.2:1,s=Math.max(1,Math.round(S*dp*big))/dp,w=21*s,dx=way==='zag'?[0,2,-2,1,-1,2,0,-2][j%8]:way==='hop'?0:Math.round(Math.sin(j*.62)*1.6),dy=way==='hop'?-Math.round(Math.abs(Math.sin(j*.62))*3):0;
    e.style.cssText+=`;width:${w}px;height:${w}px;left:${px(x0+dx*S-w/2)}px;top:${px(y0+(y1-y0)*up+dy*S-w/2)}px;opacity:${q>.95?.25:q>.88?.5:q>.8?.75:way==='blink'&&j%4===3?.55:1}`;
    bits.forEach(([b,vx,vy,life],i)=>{b.style.opacity=j<life?1:0;b.style.left=px(x0+vx*S*Math.min(1,.35+j/7)*1.4)+'px';b.style.top=px(y0-(vy*j*2.1-j*j*.09)*S)+'px'})})()}
