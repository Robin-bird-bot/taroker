
// ================= MUSIC =================
// a piece is made of one or more parts (stems) that have the same length and always run together, so they can be faded in and out at any moment:
//   first         the first screen. The two games' sounds lie softly beside it and come forward for the side you point at or pick
//   menu-…        a main menu
//   shop-…        a fairground tune over the menu's piece, which goes on far away: the same length, tempo and chords
//   table-taroker the table, and three layers on top: a Rising constellation, an Ascended one, a Planet or an Anomaly
//   table-warot   Warot's table, and table-auction for the auction in between
// every file has a quarter second of its other end on each side, so jumping back is never heard. A browser only lets sound start after the first click or key
const MUSIC=(()=>{const LEN={first:48,'menu-taroker':64,'menu-warot':48,'table-taroker':64,'table-warot':320/7},MIX={first:{'first-base':.75,'first-taroker':.26,'first-warot':.34},'menu-taroker':{'menu-taroker':1},'menu-warot':{'menu-warot':1},'table-taroker':{'table-taroker':.8},'table-warot':{'table-warot':.85}};
  // how loud the layers are, from a plain constellation to a planet
  const SKYMIX={basic:{'table-taroker':.8},rising:{'table-taroker':.7,'table-rising':.62},ascended:{'table-taroker':.45,'table-rising':.5,'table-ascended':.72},planet:{'table-taroker':.3,'table-rising':.36,'table-cosmic':1.15}};SKYMIX.anomaly=SKYMIX.planet;
  const buf={};let bus=null,dk=null,cur=null,want=null,mix_=null,sky_='basic',duckT=0;
  const vol=()=>(FEEL.mus??.5)**1.4*.9,level=()=>{if(bus)bus.gain.setTargetAtTime(vol(),AC.currentTime,.08)},wav=a=>AC.decodeAudioData(a);
  const load=k=>buf[k]??=(async()=>{const b=atob(RSND[k]),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return wav(a.buffer)})().catch(e=>{delete buf[k];throw e});
  const setup=()=>{if(bus)return;const l=AC.createDynamicsCompressor();l.threshold.value=-8;l.knee.value=6;l.ratio.value=8;l.attack.value=.004;l.release.value=.25;bus=AC.createGain();dk=AC.createGain();bus.gain.value=0;bus.connect(dk);dk.connect(l);l.connect(AC.destination)};
  const fade=(g,v,s)=>{const t=AC.currentTime;g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(v,t,s/3)};
  // a part joins where the others are
  const part=async(p,k)=>{if(p.st[k])return p.st[k];const o=p.st[k]={g:AC.createGain()};o.g.gain.value=0;o.g.connect(p.g);let b;try{b=await load(k)}catch{delete p.st[k];return}if(cur!==p||p.st[k]!==o)return;const s=AC.createBufferSource(),t=AC.currentTime+.05,L=LEN[p.k];s.buffer=b;s.loop=true;s.loopStart=.25;s.loopEnd=.25+L;s.connect(o.g);p.t0??=t;s.start(t,.25+(t-p.t0)%L);o.s=s;fade(o.g,p.mix[k]||0,o.slow?2.4:.8);return o};
  const blend=(m,s=1.2)=>{if(!cur)return;const p=cur;p.mix=m;for(const k in m)if(m[k]>0&&!p.st[k]&&RSND[k]){part(p,k);if(p.st[k])p.st[k].slow=1}for(const k in p.st){const o=p.st[k];fade(o.g,m[k]||0,s);clearTimeout(o.off);if(!m[k])o.off=setTimeout(()=>{if(p.mix[k]||p.st[k]!==o)return;try{o.s?.stop()}catch{}delete p.st[k];delete buf[k]},s*2500)}};
  const stop=(s=1)=>{if(!cur)return;const p=cur;cur=null;fade(p.g,0,s);for(const k in p.st){clearTimeout(p.st[k].off);try{p.st[k].s?.stop(AC.currentTime+s*2.2)}catch{}delete buf[k]}};
  const play=()=>{if(!AC||AC.state!=='running'||!want||cur?.k===want)return;setup();level();stop();const g=AC.createGain();g.connect(dk?bus:AC.destination);g.gain.value=1;cur={k:want,g,st:{},mix:mix_||MIX[want]};for(const k in cur.mix)if(RSND[k])part(cur,k)};
  const to=(k,m=null)=>{want=k&&LEN[k]?k:null;mix_=m;if(!want)return stop();if(cur?.k===want)return blend(m||MIX[want]);play()};
  // at the table: the higher the constellation, the more of the music there is
  const sky=c=>{sky_=c?.tier&&SKYMIX[c.tier]?c.tier:'basic';if(want==='table-taroker'){mix_=SKYMIX[sky_];blend(mix_,3)}},game=()=>G==='taroker'?to('table-taroker',SKYMIX[sky_]):to('table-warot');
  // Warot's table has a second part for the auction: the same length, tempo and drum hits, so one can turn into the other at any moment. ready: loaded and running, but silent
  const AUC={off:{'table-warot':.85},ready:{'table-warot':.85,'table-auction':.0001},on:{'table-warot':.0001,'table-auction':.74}},auction=k=>{if(want!=='table-warot')return k==='off'?0:to('table-warot',AUC[k]);mix_=AUC[k];blend(mix_,k==='on'?1.5:k==='off'?2:.6)};
  // quieter while something else has the stage: a constellation arriving, the end of a round
  const duck=(s,v=.14)=>{if(!dk||!AC)return;fade(dk,v,.35);clearTimeout(duckT);duckT=setTimeout(()=>fade(dk,1,2.2),s*1000)};
  for(const e of['pointerup','keydown','click'])addEventListener(e,()=>{want&&!cur&&setTimeout(play,60)},true);
  document.addEventListener('visibilitychange',()=>{if(!AC)return;document.hidden?AC.suspend():AC.resume()});
  const shop=g=>to('menu-'+g,g==='warot'?{'menu-warot':.3,'shop-warot':.72}:{'menu-taroker':.3,'shop-taroker':.68});
  return{to,shop,auction,level,sky,game,duck,blend(m,s){mix_=m;blend(m,s)},side(g){to('first',!g?null:g==='warot'?{'first-base':.62,'first-warot':1.1,'first-taroker':.05}:{'first-base':.62,'first-taroker':.9,'first-warot':.05})},is:k=>RSND[k]&&/^(first|menu|table|shop)-/.test(k),get now(){return cur&&{k:cur.k,parts:Object.keys(cur.st),mix:cur.mix}},get want(){return want}}})();
