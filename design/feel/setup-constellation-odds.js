// ================= HOW OFTEN EACH CONSTELLATION COMES =================
// two choices: how the chances move (Set, Increasing, Ascending, Mixed) and how wild the sky is (Calm to Chaos). Every kind can be switched off. "Advanced" is your own odds
const TIERS=['basic','rising','ascended','planet','anomaly'],TNAME=['Basic','Rising','Ascended','Planets','Anomalies'],TCOL=['#5b78c8','#e8b04a','#d9554a','#9a5fe0','#3fc79a'],SBAG={},tierOf=c=>c.tier||'basic';
const SMODE=['Set','Increasing','Ascending','Mixed'],SLEVEL=['Calm','Normal','Wild','Chaos'];
const SKYSET={mode:1,level:1,on:[1,1,1,1,1],own:null};try{Object.assign(SKYSET,JSON.parse(localStorage.getItem('skyset')||'{}'))}catch{}
const keepSky=()=>{try{localStorage.setItem('skyset',JSON.stringify(SKYSET))}catch{}};
// before the level: percent for each kind in round n (1, 2, 3 …)
const INCR=[[100,0,0,0,0],[74,20,3,2,1],[53,30,9,5,3],[37,33,17,8,5],[27,34,23,10,6]];
const climb=u=>{const o=[];let left=100;for(const p of u){o.push(left*(1-p));left*=p}return[...o,left]};   // a Basic may turn Rising, a Rising may turn Ascended, and so on
const BASEO=[()=>[75,15,6,3,1],n=>INCR[Math.min(n,5)-1],()=>climb([.25,.35,.25,.3]),n=>{const k=Math.min(n,8)-1;return climb([.25+.07*k,.35+.04*k,.25+.03*k,.3+.02*k])}];
// Calm all but closes the door on the rare ones. Wild and Chaos lift Basic ones up a step or more: on Chaos a Rising is the least you can expect
const LEVELS=[{w:[1,.1,.06,.05,.05],cloud:.5},{w:[1,1,1,1,1],cloud:4/29},{w:[.62,1.1,1.35,1.4,1.4],lift:[.26,.08,.03,.01],cloud:.08},{w:[.03,.75,1.25,1.5,1.5],lift:[.6,.25,.08,.04],cloud:.04}];
function skyOdds(n,S_=SKYSET){let o;if(S_.own)o=[...S_.own];else{const b=BASEO[S_.mode](n),L=LEVELS[S_.level];o=b.map((v,i)=>v*L.w[i]+(i&&L.lift?b[0]*L.lift[i-1]:0))}o=o.map((v,i)=>S_.on[i]?v:0);let s=o.reduce((a,b)=>a+b,0);if(s<=0){o[Math.max(0,S_.on.findIndex(Boolean))]=1;s=1}return o.map(v=>v/s*100)}
const cloudOdds=()=>SKYSET.own?LEVELS[1].cloud:LEVELS[SKYSET.level].cloud;
let CLOUDS=0;
function nextSky(first,round){const n=first?1:round||(overG()?1:(T.gr||1)+1),o=skyOdds(n),was=skyKey(T?.con||{});let x=Math.random()*100,i=0;while(i<4&&x>=o[i])x-=o[i++];while(!o[i])i=(i+4)%5;const t=TIERS[i];
  if(!i){const p=cloudOdds(),often=p>.4;if(Math.random()<(often?.6:p)&&(often?CLOUDS<2:was!=='cloudy-sky')){CLOUDS++;return RARES['cloudy-sky']}CLOUDS=0}
  for(let k=0;k<3;k++){if(!SBAG[t]?.length)SBAG[t]=shuffle(i?Object.keys(RARES).filter(k=>RARES[k].tier===t):Object.keys(SKY));const q=SBAG[t].pop();if(q!==was)return skyBy(q)}return SKY.leo}
const skyBack=c=>{if(c.key!=='cloudy-sky')(SBAG[tierOf(c)]??=[]).unshift(skyKey(c))};

// ---- the page. Plain on purpose
function skyPage(e){let rd=1,adv=!!SKYSET.own;const moves=()=>!SKYSET.own&&(SKYSET.mode===1||SKYSET.mode===3);
  const row=(k,l)=>`<div class="sgq"><div class="seg" data-k="${k}">${l.map((n,i)=>`<button data-v="${i}">${n}</button>`).join('')}</div>${qm(k)}</div>`;
  e.innerHTML=`${row('mode',SMODE)}${row('level',SLEVEL)}<div class="rds"><span>Round</span>${[1,2,3,4,5,6].map(n=>`<button data-r="${n}">${n}</button>`).join('')}</div><div class="obar">${TIERS.map((t,i)=>`<i style="background:${TCOL[i]}"></i>`).join('')}</div><div class="kinds">${TIERS.map((t,i)=>`<button data-k5="${i}" aria-pressed="true" style="--tc:${TCOL[i]}"><u></u><span>${TNAME[i]}</span><b></b></button>`).join('')}</div><button class="adv" data-adv="1">Advanced</button><div class="myodds">${TIERS.map((t,i)=>`<label class="fsz" style="--gold:${TCOL[i]}"><span>${TNAME[i]}</span><input type="range" min="0" max="100" step="1" data-o="${i}" aria-label="${TNAME[i]}"></label>`).join('')}</div>`;
  const pc=v=>v>0&&v<1?'<1%':Math.round(v)+'%',draw=()=>{const o=skyOdds(rd);$$('.obar i',e).forEach((q,i)=>q.style.width=o[i]+'%');$$('.kinds button',e).forEach((q,i)=>{q.classList.toggle('off',!SKYSET.on[i]);q.setAttribute('aria-pressed',!!SKYSET.on[i]);$('b',q).textContent=SKYSET.on[i]?pc(o[i]):'Off'});$$('.seg',e).forEach(g=>$$('button',g).forEach((q,i)=>q.classList.toggle('on',!SKYSET.own&&SKYSET[g.dataset.k]===i)));$('.rds',e).classList.toggle('no',!moves());$('.rds',e).classList.toggle('gone',adv);$$('.rds button',e).forEach((q,i)=>q.classList.toggle('on',i+1===rd));$('.myodds',e).classList.toggle('on',adv);$('.adv',e).classList.toggle('on',adv);if(adv)$$('.myodds input',e).forEach((q,i)=>{const v=SKYSET.own?SKYSET.own[i]:Math.round(o[i]);if(+q.value!==v)q.value=v})};draw();
  e.onclick=v=>{const b=v.target.closest('button');if(!b)return;const d=b.dataset,g=b.closest('.seg');
    if(g){SKYSET.own=null;adv=false;SKYSET[g.dataset.k]=+d.v;SND.coin()}else if(d.r){rd=+d.r;SND.pick(rd)}
    else if(d.k5){const i=+d.k5;if(SKYSET.on[i]&&SKYSET.on.reduce((a,q)=>a+(q?1:0),0)<2){kick(b,1.06,160);return SND.drop()}SKYSET.on[i]=SKYSET.on[i]?0:1;SND.pick(i)}
    else if(d.adv){adv=!adv;SND.pick(2)}keepSky();draw()};
  e.oninput=v=>{const i=v.target.dataset.o;if(i==null)return;SKYSET.own=$$('.myodds input',e).map(q=>+q.value);SND.tick(+v.target.value/10);keepSky();draw()}}
