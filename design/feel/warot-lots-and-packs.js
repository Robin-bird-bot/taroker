// ================= WHAT CAN BE BID ON =================
// ---- packs. packs.py draws them and says how many cards each may hold (PACKD: x how many you get, y how many you see, if you pick). Every pack on the table has its own x and y, printed on it
// t: what it says, min: the least it goes for, w: how often it comes, go: what is in it, old: the cards come out of your discard, v: what a computer player thinks one card of it is worth
const spellsBy=f=>Object.keys(SPELLS).filter(k=>spellOn(k)&&f(SPELLS[k])),many_=(n,f)=>Array.from({length:n},f),cardOf=(rs,s)=>({s:s||pickOf(S),r:pickOf(rs)}),LOWS=[2,3,4,5,6],ROYAL=['J','Q','K','A'],plur=(n,a,b=a+'s')=>`${n} ${n>1?b:a}`;
const colorPack=(a,b,name)=>({t:x=>`${x} random ${name} cards join your deck.`,min:x=>x>3?25:0,w:1.6,v:24,go:(p,x)=>many_(x,()=>cardOf(R,pickOf([a,b])))}),elPack=(el,name)=>({el,t:x=>`${x>1?x+' random':'A random'} ${name} spell${x>1?'s':''} for your spell deck.`,min:x=>x>1?25:0,w:.5,v:32,go:(p,x)=>many_(x,()=>({spell:pickOf(spellsBy(s=>s[1]===el)),n:1}))});
const PACKS={recruits:{t:x=>`${x} random cards join your deck.`,min:x=>x>3?25:0,w:3,v:24,go:(p,x)=>warDeck(x)},
  royals:{t:x=>x>1?`${x} random face cards or Aces join your deck.`:'A random face card or Ace joins your deck.',min:x=>25*x,w:2,v:45,go:(p,x)=>many_(x,()=>cardOf(ROYAL))},
  veterans:{old:1,t:(x,y)=>`See ${y} cards from your discard. ${x>1?x+' return':'One returns'} to your deck.`,min:x=>25*(x-1),w:2,v:38,go:(p,x,y)=>shuffle([...p.lost]).slice(0,y)},
  militia:{t:x=>`${x} random cards from 2 to 6 join your deck.`,min:x=>x>5?25:0,w:2,v:15,go:(p,x)=>many_(x,()=>cardOf(LOWS))},
  champions:{t:(x,y)=>`See ${y} random cards. ${x>1?x+' join':'One joins'} your deck.`,min:x=>25*(x-1),w:2,v:36,go:(p,x,y)=>warDeck(y)},
  red:colorPack('swords','pentagrams','red'),black:colorPack('cups','wands','black'),
  sorcery:{sp:1,t:x=>`${x} random spells for your spell deck.`,min:x=>x>3?25:0,w:2.4,v:30,go:(p,x)=>many_(x,()=>({spell:freeSpell(),n:1}))},
  archmage:{sp:1,t:(x,y)=>`See ${y} spells with two or three stars. One goes to your spell deck.`,min:()=>50,w:1,v:80,go:(p,x,y)=>shuffle(spellsBy(s=>s[2]>1)).slice(0,y).map(k=>({spell:k,n:1}))},
  arsenal:elPack('basic','basic'),grove:elPack('nature','nature'),embers:elPack('fire','fire'),frost:elPack('ice','ice'),thunder:elPack('electric','electric'),zephyr:elPack('wind','wind'),arcane:elPack('magic','magic'),mayhem:elPack('chaos','chaos'),blessings:elPack('holy','holy'),
  training:{t:(x,y)=>`See ${y} perks and keep ${x>1?x:'one'}.`,min:x=>50*x,w:1.2,v:62,go:(p,x,y)=>many_(y,()=>({perk:newPerk((TN?TN.round:Q.round)+1)}))},
  destiny:{t:(x,y)=>`See ${y} Tarots and keep one.`,min:()=>100,w:.7,v:190,go:(p,x,y)=>shuffle(Object.keys(WT).map(Number).filter(k=>tarotOn(k)&&!p.t.some(t=>t.n===k))).slice(0,y).map(tarot=>({tarot}))}};
for(const k in PACKS)PACKS[k].n=PACKD[k].n;
const packOn=k=>!WS.koff.includes(k)&&(PACKS[k].el?!!WS.spell&&spellsBy(s=>s[1]===PACKS[k].el).length>0:PACKS[k].sp?!!WS.spell&&spellsBy(s=>k==='sorcery'||s[2]>1).length>0:k==='training'?!!WS.perk&&Object.keys(PERKS).some(perkOn_):k==='destiny'?!!WS.tar&&Object.keys(WT).filter(tarotOn).length>4:true);
const between_=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
// a pack, with how much is in it. least: the smallest discard at the table, because Veterans needs something to find there
function newPack(k,least=99){const D=PACKD[k],o={pack:k,x:between_(...D.x),y:D.y?between_(...D.y):0};if(k==='veterans')o.y=Math.max(D.y[0],Math.min(o.y,least));return{o,min:WS.min?PACKS[k].min(o.x,o.y):0,b:[]}}
const packLot=()=>{const least=Math.min(...AU.p.map(p=>p.ref.lost.length)),l=Object.keys(PACKS).filter(k=>packOn(k)&&(k!=='veterans'||least>=PACKD.veterans.y[0]));if(!l.length)return null;let z=Math.random()*l.reduce((a,k)=>a+PACKS[k].w,0);return newPack(l.find(k=>(z-=PACKS[k].w)<0)||l[0],least)};
// ---- cards as they are, open on the table: Jokers, Aces and face cards, alone or as a pair
function cardLot(){const n=Math.random()<.62?1:2,w=pickOf([...(WS.joke?['j']:[]),'A','A','J','Q','K']),s=shuffle([...S]),cards=w==='j'?[{j:1},{j:2}].slice(0,n).map(c=>n>1?c:{j:pickOf([1,2])}):many_(n,(_,i)=>({s:s[i],r:w}));return{o:{cards},min:WS.min?(w==='A'?50:25)*n:0,b:[]}}
// ---- one more lot. kind: t Tarot, p perk, s spell, k pack, c cards; by chance if left out
const perkMin=p=>50+(p.n.length>2?50:p.n.length>1||'JQK'.includes(p.n[0])?25:0);
const lotKinds=()=>[WS.tar&&Object.keys(WT).some(k=>tarotOn(+k))&&['t',.1],WS.perk&&Object.keys(PERKS).some(perkOn_)&&['p',.25],WS.spell&&freeSpell()&&['s',.27],['k',.28],warKinds().length&&['w',.2],['c',.08]].filter(Boolean);
function newLot(kind){const own=AU.p.flatMap(p=>p.ref.t.map(t=>t.n)),T=shuffle(Object.keys(WT).map(Number).filter(k=>tarotOn(k)&&!own.includes(k)&&!AU.lots.some(l=>l.o.tarot===k))),K=lotKinds().filter(k=>k[0]!=='t'||T.length&&!AU.lots.some(l=>l.o.tarot!=null));let z=Math.random()*K.reduce((a,k)=>a+k[1],0),k=kind||K.find(k=>(z-=k[1])<0)?.[0]||'c';
  if(k==='t'&&T.length)return{o:{tarot:T[0]},min:WS.min?100:0,b:[]};if(k==='p'){const p=newPerk((TN?TN.round:Q.round)+1);return{o:{perk:p},min:WS.min?perkMin(p):0,b:[]}}
  if(k==='s'){const s=freeSpell(),n=SPELLQ[SPELLS[s][2]];return{o:{spell:s,n},min:WS.min?SPELLS[s][2]===3?50:pickOf([0,0,0,25,25]):0,b:[]}}if(k==='w'){const w=drawWar();return{o:{war:w},min:WS.min?WARS[w].min:0,b:[]}}return k==='k'&&packLot()||cardLot()}
// ---- winning one. c: anything a pack can hold
function addTo(side,c){if(c.spell)learn(side,c.spell,c.n||1);else if(c.war)(side.war??=[]).push(c.war);else if(c.perk)side.spare.push(c.perk);else if(c.tarot!=null)side.t.push({n:c.tarot,p:slotsOf(c.tarot).map(()=>null)});else side.d.push(c.j?{j:c.j}:{s:c.s,r:c.r})}
const cardWorth=(side,c)=>c.spell?SPELLS[c.spell][2]*10:c.perk?c.perk.n.length*10+side.d.filter(q=>c.perk.n.includes(q.r)).length*3:c.tarot!=null?Math.random():c.j?4:R.indexOf(c.r);
// what came out of a pack, as a list. ask: this one is picked by hand, so the list comes with keep and take(chosen)
function giveTo(side,o,ask){if(o.cards){o.cards.forEach(c=>addTo(side,c));side.d=shuffle(side.d);return}if(!o.pack){addTo(side,o);return}
  const P=PACKS[o.pack],l=P.go(side,o.x,o.y),take=ch=>{for(const c of ch){if(P.old){const i=side.lost.indexOf(c);if(i>=0)side.lost.splice(i,1)}addTo(side,c)}side.d=shuffle(side.d)};if(!o.y||l.length<=o.x){take(l);return l}
  if(ask)return Object.assign([...l],{keep:o.x,take});const b=[...l].sort((a,c)=>cardWorth(side,c)-cardWorth(side,a)).slice(0,o.x);take(b);return b}
// ---- how it looks
const packCard=o=>`<span class="fpk"><img src="${PACKART[o.pack]}" alt="${PACKS[o.pack].n}: ${PACKS[o.pack].t(o.x,o.y)}"><img class="pkn" src="${PACKN[`${o.pack}-${o.x}-${o.y}`]}" alt=""></span>`,stackCard=l=>`<span class="lcs n${l.length}">${l.map(c=>`<img src="${src(c)}" alt="${label(c)}">`).join('')}</span>`;
const cardsName=l=>l.length<2?label(l[0]):l[0].j?'Two Jokers':`Two ${N[l[0].r]||l[0].r}s`,itemName=c=>c.war||c.spell||c.perk||c.tarot!=null?nameOf(c):`the ${label(c)}`,gotFace=c=>c.spell?tomeCard(c.spell,1):c.perk||c.tarot!=null?faceOf(c):`<img src="${src(c)}" alt="${label(c)}">`;
const noteGot=got=>{if(got?.length)note(`You got ${got.map(itemName).join(', ')}`,got[0].spell?{}:got[0].perk||got[0].tarot!=null?gotOf(got[0]):{c:got.map(c=>({...c}))})};
