// ================= RISING AND ASCENDED: names, words and rules =================
// hue: the colour Wyatt gave the word "Rising" on his own cards (the first 13 are all purple otherwise)
// card(c,all) what one card gains or loses. hand(type,cards,player) what the hand gains. times(type,cards) the whole hand that many times over. sink(c) these cards are WORTH -5
// legal(type,cards,player) which hands may be played. grow(h,p) places in the hand gained by a hand. perTurn the same after every turn. slots(p) places lost. turn(p) what happens to the cards at the start of a turn
const isJA=k=>k===11||k===14,isQ=k=>k===12,isK=k=>k===13,low7=k=>k<8,realAs=(h,f)=>h.cards.filter((c,i)=>c.j?h.as?.[i]&&f(h.as[i]):f(rk(c))).length,STRT=/Straight|Royal/;
// cards that have been in the hand since the turn before change suit
const aged=(from,to)=>p=>{const l=p.h.filter(c=>!c.j&&c.s===from&&c.age);p.h.forEach(c=>c.age=1);l.forEach(c=>turnInto(c,{s:to,r:c.r},null));return l.length};
const RISEN={
'ursa-major':{hue:192,title:'Keeper of the Frozen North',r:{text:'Cards ranked 7 to 2 are worth 0.',card:c=>low7(c.k)?-c.k:0},a:{text:'Cards ranked 7 to 2 are worth -5.',sink:c=>low7(c.k)}},
'ursa-minor':{hue:221,title:'Warden of Polaris',r:{text:'Face cards are worth 0.',card:c=>face(c)?-c.k:0},a:{text:'Face cards are worth -5.',sink:face}},
orion:{hue:205,title:'Eternal Hunter',r:{text:'Jacks and Aces gain +5. Every hand with a Jack or Ace raises your hand size by 1.',card:c=>isJA(c.k)?5:0,grow:h=>realAs(h,isJA)?1:0},a:{text:'Jacks and Aces gain +5. Every Jack or Ace you play raises your hand size by 1.',card:c=>isJA(c.k)?5:0,grow:h=>realAs(h,isJA)}},
'canis-major':{hue:226,title:'Hound of Sirius',r:{text:'Hands with two or fewer suits gain +6.',hand:(t,cs)=>new Set(cs.filter(c=>c.s).map(c=>c.s)).size<3?6:0},a:{text:'Everyone holds 4 more cards. Only flushes, straight flushes and royal flushes can be played.',size:4,legal:t=>/Flush/.test(t)}},
centaurus:{hue:150,title:'Star-Spear Prophet',r:{text:'Everyone gets 2 more play turns.',plays:2},a:{text:'Everyone gets 2 more play turns, but no discard turns.',plays:2,nodisc:1}},
lyra:{hue:262,title:'Song of Stars',r:{text:'Everyone holds 4 more cards.',size:4},a:{text:'Everyone holds 2 more cards every turn.',size:2,perTurn:2}},
bootes:{hue:236,title:'The Sky Shepherd',r:{text:'When you draw, see 2 cards more than you would draw and discard 2 of them.',see:()=>2},a:{text:'When you draw, see twice as many cards and discard half of them.',see:n=>n}},
cassiopeia:{hue:318,title:'Queen of the Stars',r:{text:'Queens are worth 20. Cards in a hand without a Queen lose 5.',card:(c,all)=>isQ(c.k)?8:all&&!all.some(q=>isQ(q.k))?-5:0},a:{text:'Queens are worth 20. A hand with a Queen gives you another play turn, up to 4.',card:c=>isQ(c.k)?8:0,more:(h,p)=>realAs(h,isQ)&&(p.qx||0)<4?(p.qx=(p.qx||0)+1,1):0}},
andromeda:{hue:336,title:'Princess of Chains',r:{text:'Everyone loses 5 on every hand for each victory they have.',hand:(t,cs,p)=>-5*(p?.w||0)},a:{text:'Everyone loses a hand slot for each victory they have.',slots:p=>p.w||0}},
pegasus:{hue:178,title:'Wings of the Celestial',r:{text:'Aces are worth 30.',card:c=>c.k===14?19:0},a:{text:'Aces are worth 0, but double the value of the hand they are in.',card:c=>c.k===14?-11:0,times:(t,cs)=>cs.some(c=>c.k===14)?2:1}},
crux:{hue:26,title:'Southern Cross',r:{text:'All Tarots played this round come back to your hand.',back:'round'},a:{text:'All Tarots you play come back on your next turn, except Fools.',back:'turn'}},
hydrus:{hue:132,title:'Great Sky Serpent',r:{text:'Straights can be made of 4 to 8 cards.',run:8},a:{text:'Straights can be made of 4 to 13 cards. Every straight you play gives you 3 more hand slots.',run:13,grow:h=>STRT.test(h.type)?3:0}},
monoceros:{hue:210,title:'The Monolithic Wonder',r:{text:'After every turn, a random card from your hand is played as a High Card. It does not use a play turn.',auto:1},a:{text:'A High Card gives +20 to every card of its rank in your other hands, and +10 to every card of its suit.',peers:1}},
aries:{hue:352,title:'Ram of Fire',r:{text:'At the end of your turn, discard three cards. Then draw.',shed:3},a:{text:'At the end of your turn, discard all your cards. Then draw.',shed:99}},
pisces:{hue:204,title:'Dream Watchers',r:{text:'Pairs and Two Pairs gain +10 and let you draw 4 extra cards.',hand:t=>/^(Pair|Two Pair)$/.test(t)?10:0,bonus:h=>/^(Pair|Two Pair)$/.test(h.type)?4:0},a:{text:'Playing a pair does not use a play turn, and you draw again at once. No pairs of a rank already in one of your hands.',free:h=>h.type==='Pair',legal:(t,cs,p)=>t!=='Pair'||!cs.some(c=>c.k<15&&(p?.hands||[]).some(h=>h.cards.some((q,i)=>(q.j?h.as?.[i]:rk(q))===c.k)))}},
aquarius:{hue:208,title:'Vessel of Flooding Stars',r:{text:'2s, 3s and 4s are worth 13.',card:c=>c.k<5?13-c.k:0},a:{text:'After every turn, the Swords and Cups in your hand go up a rank. Pentagrams and Wands go down one.',turn:p=>{if(p.st<2)return 0;let n=0;p.h.forEach(c=>{if(c.j)return;const i=R.indexOf(c.r)+(c.s==='swords'||c.s==='cups'?1:-1);if(i<0||i>=R.length)return;turnInto(c,{s:c.s,r:R[i]},null);n++});return n}}},
capricornus:{hue:232,title:'Sea-Goat of the Abyss',r:{text:'Cups gain +4. Swords become Cups after being in your hand for a turn.',card:c=>c.s==='cups'?4:0,turn:aged('swords','cups')},a:{text:'Cups gain +5. Only Swords and Cups can be played.',card:c=>c.s==='cups'?5:0,legal:(t,cs)=>cs.every(c=>c.w||c.s==='swords'||c.s==='cups')}},
sagittarius:{hue:250,title:'The Infinite Archer',r:{text:'You may sacrifice a Sword to take its value off an opponent’s hand. It does not use a discard turn.',swords:1},a:{text:'Playing does not use a play turn. When someone reaches 100 points, everyone else gets one more turn.',race:1}},
scorpius:{hue:339,title:'Venom of the Heavens',r:{text:'Wands gain +10 and Pentagrams +5. Swords and Cups lose 10.',card:c=>({wands:10,pentagrams:5,swords:-10,cups:-10})[c.s]||0},a:{text:'Wands gain +20, but become Cups after being in your hand for a turn.',card:c=>c.s==='wands'?20:0,turn:aged('wands','cups')}},
virgo:{hue:322,title:'Planetary Purifier',r:{text:'Each time you play a pair, draw a card of a rank you choose.',wish:h=>h.type==='Pair'},a:{text:'Pairs can only be made of two neighboring ranks, but are worth four times as much.',near2:1,times:t=>t==='Pair'?4:1}},
libra:{hue:150,title:'Cosmic Justice',r:{text:'The player closest to 60 points wins. Ties go to both.',near:60},a:{text:'If you played as many Cups and Swords as Pentagrams and Wands, gain +50.',even:50}},
leo:{hue:15,title:'The Sun King',r:{text:'Kings are worth 20. Every other card in a hand with a King is worth 1.',card:(c,all)=>isK(c.k)?7:all?.some(q=>isK(q.k))?1-val(c.k):0},a:{text:'Kings are worth 20, and +5 for every other face card in the hand. Every other card in a hand with a King is worth 1.',card:(c,all)=>isK(c.k)?7+5*Math.max(0,(all||[]).filter(face).length-1):all?.some(q=>isK(q.k))?1-val(c.k):0}},
cancer:{hue:353,title:'Claw of Tides',r:{text:'Every turn, 2 random cards become copies of 2 other cards in your hand.',turn:p=>{const l=shuffle(p.h.filter(c=>!c.j&&!c.blind));if(l.length<4)return 0;for(const i of[0,1])turnInto(l[i],{s:l[i+2].s,r:l[i+2].r},null);return 2}},a:{text:'Every turn, up to 7 cards in your hand become random cards.',turn:p=>{const l=shuffle(p.h.filter(c=>!c.j&&!c.blind)).slice(0,Math.random()*8|0);l.forEach(c=>turnInto(c,{s:pickOne(S),r:pickOne(R)},null));return l.length}}},
gemini:{hue:40,title:'The Twilight Twins',r:{text:'Only one type of hand can be played. Your first hand decides yours.',lock:1},a:{text:'Only one type of hand can be played. Your first hand decides yours. Every hand gives you 3 more hand slots.',lock:1,grow:()=>3}},
taurus:{hue:24,title:'The Twilight Bull',r:{text:'Each card in your final hand gains +10.',last:10},a:{text:'Each card in your final hand gains +10. You gain a hand slot after every turn.',last:10,perTurn:1}}};
for(const id in RISEN){const e=RISEN[id];for(const[k,tier]of[['r','rising'],['a','ascended']])RARES[id+'-'+tier]=rareOf(id,tier,{hue:e.hue,...(k==='a'?{title:e.title}:{}),...e[k]})}
// ================= PLANETS AND ANOMALIES =================
// hold: how many cards everybody holds instead of 7. worth: what every card is worth. runMin: the shortest long straight. disc: discard turns. wins: how many victories the round counts for. sat: how colourful it is
const flipRank=k=>k<14?15-k:k,SPACE={
'black-hole':{hold:3},
'blood-moon':{name:'Blood Moon',hue:352,sat:85,text:'Everyone who scores under 100 points loses a victory.',blood:100},
uranus:{name:'Uranus',hue:142,sat:70,text:'A random number from 1 to 20 is chosen. All cards are worth that many points.',roll:1,worth:10},
neptune:{name:'Neptune',hue:222,sat:88,text:'Everyone holds 5 cards. Hands of 4 or more cards are worth four times as much.',hold:5,times:(t,cs)=>cs.length>3?4:1},
jupiter:{name:'Jupiter',hue:18,sat:90,text:'Everyone holds 12 cards. Straights, flushes and straight flushes can be as long as you like.',hold:12,run:12,runMin:5,long:1},
saturn:{name:'Saturn',hue:278,sat:70,text:'Everything Tarots add is doubled. Everyone draws a Tarot at the start of the round.',tarot2:2,tarots:1},
mars:{name:'Mars',hue:14,sat:85,text:'Everyone gets 6 discard turns. Half the value of everything you discard is taken off your score.',disc:6,toll:2},
pluto:{name:'Pluto',hue:200,sat:82,text:'Only 2s, 3s, 4s and 5s can be drawn.',only:[2,3,4,5]},
venus:{name:'Venus',hue:40,sat:88,text:'All ranks are reversed. A 2 is worth a King and a King is worth 2.',card:c=>c.k<14?flipRank(c.k)-c.k:0},
mercury:{name:'Mercury',hue:215,sat:12,text:'Every card in your hand changes to a random suit every turn.',turn:p=>{const l=p.h.filter(c=>!c.j&&!c.blind);l.forEach(c=>turnInto(c,{s:pickOne(S),r:c.r},null));return l.length}},
comet:{name:'Comet',hue:322,sat:85,text:'Everyone gets 1 play turn and 5 discard turns. Counts as 2 victories.',disc:5,wins:2},
supernova:{name:'Supernova',hue:48,sat:88,text:'Everyone holds 3 cards. On your 5th turn, draw ten.',hold:3,burst:5},
'cloudy-sky':{name:'Cloudy Sky',hue:218,sat:30,text:'No effect.',soft:1,tier:'basic'},
'false-star':{name:'False Star',hue:210,sat:62,text:'Nobody wins this round. Everyone draws a Tarot for every 40 points they scored.',edge:7,soft:1,tier:'anomaly',nowin:1,per:40},
eclipse:{name:'Eclipse',hue:38,sat:85,text:'Tarots and Rituals have no effect.',edge:8,tier:'anomaly',mute:true,void:1},
'super-moon':{name:'Super Moon',hue:225,sat:14,text:'All cards are worth 10.',edge:9,tier:'anomaly',worth:10},
'micro-moon':{name:'Micro Moon',hue:230,sat:12,text:'All cards are worth 1.',edge:10,soft:1,tier:'anomaly',worth:1},
invasion:{steal:3},aurora:{wins:2}};
for(const k in SPACE)RARES[k]={id:k,key:k,tier:'planet',stars:[],lines:[],box:[0,0,137,187],...RARES[k],...SPACE[k]};
// one hand to play, however many the players chose for a round
Object.defineProperty(RARES.comet,'plays',{enumerable:true,get:()=>1-GS.plays});
Object.defineProperty(RARES.uranus,'text',{get(){return T?.con===this&&!T.hideSky?`All cards are worth ${this.worth} this round.`:SPACE.uranus.text}});
const isVoid=()=>!!T?.con?.void;
const skyBy=k=>SKY[k]||RARES[k],conName=c=>c.name+(tierWord(c)?' '+tierWord(c):''),hasBase=c=>c.tier==='rising'||c.tier==='ascended';


// ---- what a Constellation does to the points. A card never drops below 0, unless its card says it is worth less
function skyOn(cards,pts,type,last){const c=T?.con;if(!c)return{add:cards.map(()=>0),hand:0};const P=READER||{},safe=k=>rHas(P,70)||actOf(P,80)?.ranks?.some(r=>rk({r})===k.k),
  add=cards.map((k,i)=>{if(c.worth!=null){const v=c.worth-pts[i];return k.dead||v<0&&safe(k)?0:v}if(k.k>90&&!k.s&&!c.last)return 0;if(c.sink?.(k))return safe(k)?0:-pts[i]-5;const v=Math.max(-pts[i],(k.k>90&&!k.s?0:c.card?.(k,cards)||0)+(c.last&&last?c.last:0)+(c.peers?peerAdd(k,P):0));return v<0&&safe(k)?0:v});
  let hand=c.hand?.(type,cards,P)||0;const m=c.times?.(type,cards)||1;if(m>1)hand+=(m-1)*(pts.reduce((a,b)=>a+b,0)+add.reduce((a,b)=>a+b,0)+(BON[type]||0));return{add,hand}}
const peerAdd=(k,P)=>(P.hands||[]).reduce((a,h)=>{const q=h.cards?.[0];return h===P.cur||h.type!=='High Card'||!q||q.j?a:a+(k.k===rk(q)?20:0)+(k.s===q.s?10:0)},0);
const floor0=n=>T?.con?.sink?n:Math.max(0,n);
const legalHand=(P,t,cs)=>{const c=T?.con;return!c||(!c.lock||!P?.lock||P.lock===t)&&(!c.legal||c.legal(t,cs,P))};

// ---- the best hand someone can make. With many cards only the hands worth looking at are tried
function bestOf(p,h,worth=(s,j)=>j.score){let b=null;eachHand(p,h,s=>{const j=judge(s);if(!j)return;const w=worth(s,j);if(!b||w>b[2])b=[s,j.score,w]});return b}
function eachHand(p,h,fn){READER=p;const most=most6(p),seen=new Set,tryIt=s=>{if(!s.length||s.length>most)return;const k=s.map(c=>h.indexOf(c)).sort((a,b)=>a-b).join();if(seen.has(k))return;seen.add(k);fn(s)};
  if(h.length<9){for(let m=1;m<1<<h.length;m++)tryIt(h.filter((_,i)=>m>>i&1));return}
  const js=h.filter(c=>c.j),n=h.filter(c=>!c.j),by_=(f,l=n)=>{const m=new Map;l.forEach(c=>{const k=f(c);m.has(k)||m.set(k,[]);m.get(k).push(c)});return[...m.values()]},G_=by_(rk).sort((a,b)=>rk(b[0])-rk(a[0])),S_=by_(c=>c.s).map(l=>l.sort((a,b)=>rk(b)-rk(a))),J=[[],...js.map((_,i)=>js.slice(0,i+1))];
  h.forEach(c=>tryIt([c]));for(const j of J){G_.forEach(g=>{for(let k=1;k<=Math.min(4,g.length);k++)tryIt([...g.slice(0,k),...j])});const two=G_.filter(g=>g.length+j.length>1).slice(0,6);two.forEach((a,i)=>two.forEach((c,k)=>{if(k===i)return;tryIt([...a.slice(0,2),...c.slice(0,2)]);tryIt([...a.slice(0,3),...c.slice(0,2)]);tryIt([...a.slice(0,2),...c.slice(0,2),...j.slice(0,1)])}));
    S_.forEach(l=>{for(const k of[4,5,6])tryIt([...l.slice(0,k-j.length),...j])});G_.forEach((a,i)=>{const c=G_[i+1];c&&tryIt([a[0],c[0]])});
    for(const pool of[n,...S_]){const at_=k=>pool.find(c=>rk(c)===k||k===1&&rk(c)===14);for(let len=4;len<=Math.min(13,most);len++)for(let lo=1;lo+len-1<=14;lo++){const s=[];let miss=0;for(let k=lo;k<lo+len;k++){const c=at_(k);c&&!s.includes(c)?s.push(c):miss++}if(miss<=j.length&&miss===j.length)tryIt([...s,...j])}}}}
// what a computer player keeps when only some hands may be played: its longest suit, or the suits that count
const keepFor=p=>{if(T.con.size){const m=S.map(s=>p.h.filter(c=>c.j||c.s===s)).sort((a,b)=>b.length-a.length)[0];return m.length<5?m:[]}return p.h.filter(c=>c.j)};
// Rising Libra wants to land near 60, not as high as possible
const aimOf=p=>{const c=T.con;if(c.near){const now=p.hands.reduce((a,h)=>a+h.score,0),left=Math.max(1,p.plays);return(s,j)=>-Math.abs(now+j.score*(left>1?1:1)-c.near*(left>1?(p.hands.length+1)/(p.hands.length+left):1))}return undefined};

// ---- a round begins
function skyRound(p){const c=T.con;p.grow=0;p.lock=null;p.tp=[];p.qx=0;p.st=0;p.plays=Math.max(1,p.plays+(c.plays||0));p.disc=c.disc??(c.nodisc?0:GS.disc);T.most=p.disc;p.toll=0;if(c.tarots&&!p.me)drawFor(p);T.fin=false}
// a hand has just been laid down. true when it did not use up a play turn
function skyLaid(p,h){const c=T.con;if(c.lock&&!p.lock)p.lock=h.type;p.grow=(p.grow||0)+(c.grow?.(h,p)||0);const more=c.more?.(h,p)||0;p.plays+=more;if(h.auto)return true;if(c.free?.(h))return true;if(c.race&&!T.fin){if(p.hands.reduce((a,q)=>a+q.score,0)+plusOf(p)>=100||p.hands.length>11){T.fin=true;T.p.forEach(q=>q.plays=q===p?1:1);note(`${p.n} reached 100`)}else return true}return false}
// the other players: what the end of a turn does to their hand
function botEnd(p,h){const c=T.con;if(h?.auto)return;p.grow=(p.grow||0)+(c.perTurn||0);if(c.auto&&p.h.length){const k=pickOne(p.h),q=p.plays;lay(p,[k],'High Card',[],false,true)}if(c.shed&&p.plays)p.h=c.shed>9?[]:[...p.h].sort((a,b)=>(b.j?99:rk(b))-(a.j?99:rk(a))).slice(0,-c.shed||p.h.length);
  const need=Math.max(0,rMost(p)-p.h.length),ex=c.see&&need?c.see(need):0;draw7(p,ex);for(let k=0;k<ex&&p.h.length>rMost(p);k++){const n=q=>p.h.filter(z=>rk(z)===rk(q)).length,w=p.h.filter(q=>!q.j).sort((a,b)=>n(a)*20+rk(a)-n(b)*20-rk(b))[0];p.h=p.h.filter(q=>q!==w)}
  for(let k=c.bonus?.(h||{})||0;k>0;k--)deal1(p);if(h&&c.wish?.(h)){const m=[...p.h].filter(q=>!q.j).sort((a,b)=>p.h.filter(z=>z.r===b.r).length-p.h.filter(z=>z.r===a.r).length||rk(b)-rk(a))[0];if(m)wishFor(p,m.r)}}
// a card of that rank out of the draw pile. If there is none left, a new one
const wishFor=(p,r)=>{const l=p.d.filter(c=>c.r===r);let c=l.length?pickOne(l):null;if(c)p.d.splice(p.d.indexOf(c),1);else c={s:pickOne(S),r};p.h.push(c);return c};
// the start of somebody's turn
function skyTurn(p){p.st=(p.st||0)+1;if(!p.me&&T.con.burst&&p.plays===1)for(let k=0;k<10;k++)deal1(p);return T.con.turn?.(p)||0}
// Mars: what you throw away is counted, and half of it comes off your score
function tollFor(p,cs){const c=T.con;if(!c.toll||!cs.length)return;p.toll=(p.toll||0)+cs.reduce((a,q)=>a+(q.j?10:val(rk(q))),0);const n=-Math.floor(p.toll/c.toll),x=(p.plus??=[]).find(x=>x.r==='sky');x?x.n=n:n&&p.plus.push({r:'sky',n})}
// Tarots that come back
const isFool=t=>/Fool/.test(by(t).name),skyTarot=(p,t)=>{if(T.con?.back&&p)(p.tp??=[]).push(t)};
async function giveBack(p){const c=T.con,l=(p.tp||[]).filter(t=>c.back==='round'||!isFool(t));p.tp=[];if(!l.length)return;note(`${p.me?'Your':p.n+'’s'} Tarots came back`);if(!p.me){p.tar.push(...l);return}SND.magic();for(const t of l){T.x.push({tarot:t,kind:'x'});refan();SND.draw?.(1);await nap(150)}}
const skyFlash=()=>{if(!fxLevel())return;SND.star(4,8);$('#tsky')?.animate([{opacity:1,filter:'brightness(2.6)'},{}],{duration:620/FEEL.speed})};

// ---- your own turn
async function skyStart(me){if(T.con.back==='turn')await giveBack(me);if(skyTurn(me)){skyFlash();await showTurns()}if(T.con.burst&&me.st===Math.min(T.con.burst,GS.plays+GS.disc)&&me.plays){skyFlash();shake(3);for(let k=0;k<10;k++)deal1(me);await drawNew()}await skyStuck(me)}
// nothing you hold can be played and there is nothing left to discard with: one discard is given, so nobody gets stuck
async function skyStuck(me){if(me.plays&&me.h.length&&!me.h.some(c=>c.blind)&&(T.con.legal||T.con.lock)&&!bestOf(me,me.h)){if(!me.d.length){me.plays=0;note('You had no hand left to play')}else if(!me.disc){me.disc=1;T.most=Math.max(1,T.most);status()}}}
async function autoHand(me){const l=me.h.filter(c=>!c.blind);if(!l.length)return;const c=pickOne(l),k=COUNT-1,from=new Map([[c,c.el?.isConnected?c.el.getBoundingClientRect():new DOMRect(innerWidth/2,innerHeight,8*U,11*U)]]);skyFlash();await nap(160);me.shown=total(me);c.sel=false;lay(me,[c],'High Card',[],false,true);const h=me.hands.at(-1);h.hide=fxLevel()>0;fan.cards=fan.cards.filter(q=>q!==c);drawFan();seats();cols(true);
  if(h.hide){await perform(h,{color:me.c,from,target:()=>{const e=$$(`.hand[data-p="${k}"]`).at(-1);return{cards:$$('.r>*',e),score:$('.t b',e)}}});h.hide=false;cols()}await roll(me,k)}
// before you draw back up
async function skyEnd(me){const c=T.con,h=me.fresh;me.grow=(me.grow||0)+(c.perTurn||0);if(c.auto)await autoHand(me);if(c.shed&&me.plays&&me.h.length){if(c.shed>9){const cs=[...me.h],es=dropFrom(cs);me.thrown=0;await Promise.all(es.map((e,i)=>nap(i*55).then(()=>toDiscard(e,cs[i],i))))}else{using('c','Choose three cards to discard');const n=Math.min(c.shed,me.h.length);await lose(await fromHand(()=>true,n,n))}}}
// of the cards you just saw, some go
async function skySee(me,had,ex){const got=me.h.filter(c=>!had.has(c)&&!c.blind);ex=Math.min(ex,got.length-1);if(ex<1)return;await nap(200);using('c',`Choose ${ex===1?'a card':ex+' cards'} to discard`);const off=scene(),{els,R_}=layRow(got);hideFan(got,1);await nap(320+got.length*35);const k=await someOf(els,ex,R_.low,ex);off();const out=k.map(i=>got[i]);me.h=me.h.filter(c=>!out.includes(c));fan.cards=fan.cards.filter(c=>!out.includes(c));drawFan();let n=0;await Promise.all(els.map((e,i)=>k.includes(i)?toDiscard(e,got[i],n++):backToFan(e,got[i])))}
// after you drew back up: extra cards, and the card you may wish for
async function skyMore(me){const c=T.con,h=me.fresh;me.fresh=null;if(!h||!me.plays)return;const n=c.bonus?.(h)||0;if(n&&me.d.length){skyFlash();for(let k=0;k<n;k++)deal1(me);await drawNew()}
  if(c.wish?.(h)){using('c','Choose the rank of the card you draw');const{els,got,cs}=await askRanks(1);clearAsk(els,got);await nap(200);skyFlash();const q=wishFor(me,cs[0].r);me.h.pop();const[cx,cy]=center(),e=loose(face1(q),3*U,cx,cy);e.s={x:cx,y:cy,w:2*U,a:-160};await go(e,cx,cy,{w:12*U,ms:340});await nap(120);await intoHand(e,q)}}
// the first cards of the round are seen the same way
async function skyOpen(me){const c=T.con;if(!c.see)return;const ex=Math.min(c.see(me.h.length),me.d.length);if(!ex)return;for(let k=0;k<ex;k++)deal1(me);await drawNew();await skySee(me,new Set,ex)}
// Rising Sagittarius: a Sword leaves your hand and hits somebody else's
async function swordOff(c){const foes=T.p.filter(p=>!p.me),es=foes.flatMap(p=>p.hands.map((h,i)=>h.dark||!h.cards.length?null:handAt(p,i)).filter(Boolean));using('c','Choose the hand it hits');const t=await pickOn(es,handTip(c));if(!t)return 0;const p=T.p[t.dataset.p],i=+t.dataset.i,[e]=dropFrom([c]);ME().thrown=0;T.out.push(c);await swordHit(e,p,i,val(rk(c)));note(`You sacrificed the ${label(c)} against ${p.n}`)}
async function swordHit(e,p,i,v){const[x,y]=mid($('.r',handAt(p,i)));SND.whoosh();await go(e,x,y,{w:7*U,ms:300,arc:7,spin:360});SND.slam(1);shake(2);burst(x,y,{n:30,colors:['#c9b8ff','#fbf1de','#8f7bff'],speed:3,up:.7,life:30});ring(x,y,'#a99bff',40,3);gone1(e);bonus(p.hands[i],'sky',-Math.min(v,p.hands[i].score));await rescore(p);tPiles()}
async function botSword(p,i){const c=T.con;if(!c.swords||!p.plays&&!p.h.length||Math.random()<.45)return;const k=p.h.filter(q=>!q.j&&q.s==='swords').sort((a,b)=>rk(b)-rk(a))[0],f=T.p.filter(q=>q!==p).flatMap(q=>q.hands.map((h,n)=>({q,h,n}))).filter(o=>!o.h.dark&&o.h.score>8).sort((a,b)=>total(b.q)-total(a.q)||b.h.score-a.h.score)[0];if(!k||!f)return;p.h=p.h.filter(q=>q!==k);const s=seatSpot(i),e=loose(face1(k),5*U,s.x,s.y);e.s={x:s.x,y:s.y,w:5*U,a:0};note(`${p.n} sacrificed the ${label(k)} against ${f.q.me?'you':f.q.n}`);await go(e,s.x,s.y+6*U,{w:8*U,ms:240});await swordHit(e,f.q,f.n,val(rk(k)));draw7(p)}
// Ascended Libra weighs what everyone played
async function skyJudge(){const c=T.con;if(c.back==='round')for(const p of T.p)await giveBack(p);if(!c.even)return;for(const[i,p]of T.p.entries()){const l=p.hands.flatMap(h=>h.cards).filter(q=>!q.j),a=l.filter(q=>q.s==='cups'||q.s==='swords').length;if(!l.length||a*2!==l.length)continue;skyFlash();(p.plus??=[]).push({r:'sky',n:c.even});cols();const e=$(`.seat[data-p="${i}"] .s`);if(e){const[X,Y]=mid(e);float(X,Y,'+'+c.even,'fx',1.2)}note(`${p.n} balanced the scales: +${c.even}`);await roll(p,i);await nap(260)}}
// False Star pays everybody in Tarots
async function skyPay(){const c=T.con;if(!c.per)return;for(const[i,p]of T.p.entries()){const n=Math.floor(Math.max(0,total(p))/c.per);if(!n)continue;skyFlash();note(`${p.n} drew ${n} Tarot${n>1?'s':''} from False Star`);const s=seatSpot(i);float(s.x,s.y,`+${n} Tarot${n>1?'s':''}`,'fx',.9);if(p.me)for(let k=0;k<n;k++)await extraTarot();else for(let k=0;k<n;k++)drawFor(p);await nap(240)}}
// what a Constellation does once it is clear who won: Blood Moon takes victories, Invasion takes Tarots
async function skyToll(won){const c=T.con;if(c.blood)for(const[i,p]of T.p.entries())if(total(p)<c.blood&&p.w>0){p.w--;p.won?.pop();delete p.soon;const e=$(`.seat[data-p="${i}"] .wins`),[x,y]=e?mid(e):center();SND.sag?.();float(x,y,'-1 victory','bad',.9);burst(x,y,{n:26,colors:['#ff2a3a','#7a0f1a','#ff9a9a'],speed:2.4,up:-.4,life:36});note(`${p.n} scored under ${c.blood} and lost a victory`);await nap(260);seats()}
  if(c.steal)for(const p of won){if(p.me){const l=shuffle([...T.x]).slice(0,c.steal);if(!l.length)continue;const[x0,y0]=mid($('.felt'));fan.up=false;const es=l.map(q=>{const a=q.el?.isConnected?pose(q):{x:innerWidth/2,y:innerHeight,w:8*U},e=loose(tarot(by(q.tarot),{game:'taroker',band:true},'--w:100%'),a.w*.9,a.x,a.y);e.s={x:a.x,y:a.y,w:a.w*.9,a:0};return e});T.x=T.x.filter(q=>!l.includes(q));fan.cards=fan.cards.filter(q=>!l.includes(q));drawFan();skyFlash();cue('beam',{v:.7});await Promise.all(es.map((e,k)=>go(e,x0+(k-1)*3*U,y0-innerHeight*.75,{w:2*U,ms:900,delay:k*140,spin:220}).then(()=>e.remove())));note(`The Invasion took ${l.length} of your Tarots`)}else{const n=Math.min(c.steal,p.tar.length);shuffle(p.tar);p.tar.splice(0,n);if(n){const s=seatSpot(T.p.indexOf(p));float(s.x,s.y,`-${n} Tarot${n>1?'s':''}`,'bad',.9);note(`The Invasion took ${n} of ${poss(p.n)} Tarots`);await nap(260)}}}}
const winnersOf=t=>{if(T.con.nowin)return()=>false;const n=T.con.near;if(n!=null){const d=t.map(x=>Math.abs(x-n)),m=Math.min(...d);return i=>d[i]===m}const m=Math.max(...t);return i=>t[i]===m};
// to try one out: the round starts again under it, with new cards and nothing played
async function skyRestart(c){const me=ME();T.busy=true;status();T.con=c;T.hideSky=true;T.open=T.dark=false;T.p.forEach(p=>{Object.assign(p,{hands:[],world:[],extra:0,shown:0,plays:GS.plays,disc:GS.disc,h:[],plus:[],half:false,chain:null,pair:null,trance:0,aside:null,turns:0,thrown:0});p.d=rDeck(p);skyRound(p);firstHand(p)});T.out=[];fan.cards.forEach(q=>{q.sel=false});seats();cols();rTray();status();await reveal(c);await drawNew();await skyOpen(me);return others()}
