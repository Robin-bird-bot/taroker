// ================= FEEL: sounds, particles and the scoring show =================
// Everything here is decoration. It is told what already happened and never changes the game.
const FEEL={fan:1,fx:2,speed:1,vol:.6,skip:false,on:false,run:0,pending:new Set()};   // fx: 2 full, 1 calm, 0 off
try{Object.assign(FEEL,JSON.parse(localStorage.getItem('feel')||'{}'))}catch{}
const keepFeel=()=>{try{localStorage.setItem('feel',JSON.stringify({fan:FEEL.fan,fx:FEEL.fx,speed:FEEL.speed,vol:FEEL.vol}))}catch{}};
const still=matchMedia('(prefers-reduced-motion:reduce)');const fxLevel=()=>still.matches?0:FEEL.fx;
// how big a hand feels, 0 to 5
const TIER={'High Card':0,'Pair':0,'Two Pair':1,'Three of a Kind':1,'Straight':1,'Flush':2,'Full House':2,'Four of a Kind':3,'Straight Flush':4,'Royal Flush':5},HEAT=['#fbf1de','#7fd6c2','#f2b632','#ff7f32','#ff4f9a','#ff4f9a'];
const SUITC={swords:'#cfc8dc',cups:'#4a90ff',pentagrams:'#ff4a3d',wands:'#b06cff'};
// waits, all of them cut short when the player taps to skip. A new game stops old ones
function nap(ms){const r=FEEL.run;return new Promise((ok,no)=>{const go=()=>{clearTimeout(t);FEEL.pending.delete(go);r===FEEL.run?ok():no('stop')},t=setTimeout(go,FEEL.skip?0:ms/FEEL.speed);FEEL.pending.add(go)})}
const safely=p=>p.catch(e=>{if(e!=='stop')throw e});
function skipShow(){FEEL.skip=true;[...FEEL.pending].forEach(f=>f());document.getAnimations().forEach(a=>{if(a.effect?.target?.closest?.('#show'))a.finish()})}
function stopFeel(){aim=null;FEEL.run++;[...FEEL.pending].forEach(f=>f());FEEL.on=FEEL.skip=false;bits=[];rings=[];mends=[];document.body.style.translate=''}

// ---------- sounds, all made on the spot from simple waves ----------
let AC,OUT;
function wake(){if(!AC){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;AC=new C();const c=AC.createDynamicsCompressor();OUT=AC.createGain();OUT.connect(c);c.connect(AC.destination)}if(AC.state==='suspended')AC.resume();OUT.gain.value=FEEL.vol}
addEventListener('pointerdown',wake,true);addEventListener('keydown',wake,true);
const ready=()=>AC&&AC.state==='running'&&FEEL.vol>0&&!FEEL.skip;
function tone(f,len,{type='square',v=.12,at=0,to=0,hold=0}={}){if(!ready())return;const t=AC.currentTime+at,o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+len);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.004);if(hold)g.gain.setValueAtTime(v,t+hold);g.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(g);g.connect(OUT);o.start(t);o.stop(t+len+.02)}
let lastRiffle=0,NOISE;function hiss(len,{f=1200,to=0,v=.2,at=0,kind='lowpass'}={}){if(!ready())return;if(!NOISE){NOISE=AC.createBuffer(1,AC.sampleRate,AC.sampleRate);const d=NOISE.getChannelData(0);let h=0;for(let i=0;i<d.length;i++){if(i%4===0)h=Math.random()*2-1;d[i]=h}}
  const t=AC.currentTime+at,s=AC.createBufferSource(),b=AC.createBiquadFilter(),g=AC.createGain();s.buffer=NOISE;s.loop=true;b.type=kind;b.frequency.setValueAtTime(f,t);if(to)b.frequency.exponentialRampToValueAtTime(to,t+len);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+len);s.connect(b);b.connect(g);g.connect(OUT);s.start(t,Math.random()*.5);s.stop(t+len+.02)}
const STEPS=[0,2,4,7,9,12,14,16,19,21,24,26,28],note_=(n,base=330)=>base*2**(STEPS[Math.min(n,12)]/12);
const SND={
  pick:n=>tone(note_(n,440),.06,{v:.05,type:'triangle'}),drop:()=>tone(300,.06,{v:.05,type:'triangle',to:220}),
  ready:t=>[0,1,2].slice(0,t>1?3:2).forEach(i=>tone(note_(i*2+t,523),.09,{v:.05,at:i*.05})),
  riffle:(i,n=7)=>{const t=performance.now();if(t-lastRiffle<22)return;lastRiffle=t;hiss(.03,{f:2400+i*210,to:1500+i*120,v:.16,kind:'bandpass'});tone(note_(Math.min(i,12),294),.045,{type:'triangle',v:.045})},
  thud:(i,q=1)=>{tone(135-i*4,.17,{type:'triangle',v:.34*q,to:42});hiss(.07,{f:900,to:200,v:.24*q});tone(note_(i),.12,{v:.075*q,at:.012});tone(note_(i)*2,.09,{type:'triangle',v:.07*q,at:.02})},
  flick:(q=1)=>hiss(.05,{f:3800,to:1400,v:.13*q,kind:'bandpass'}),land:(q=1)=>{hiss(.06,{f:700,v:.2*q});tone(150,.07,{type:'triangle',v:.16*q,to:80})},
  pop:(i,q=1)=>{tone(note_(i),.11,{v:.1*q});tone(note_(i)*2,.08,{type:'triangle',v:.09*q,at:.012})},
  magic:()=>[0,3,5,8,10].forEach((n,i)=>tone(note_(n,392),.22,{type:'triangle',v:.1,at:i*.045})),
  slam:t=>{tone(170+t*10,.38,{type:'triangle',v:.45,to:38});hiss(.14+t*.07,{f:1500+t*500,to:120,v:.24+t*.05});tone(82,.2,{v:.08})},
  win:t=>{const run=[0,2,3,5,7,8,10,12].slice(0,3+t);run.forEach((n,i)=>{tone(note_(n,392),.16,{v:t>4?.14:.09,at:i*.075});if(t>2)tone(note_(n,392)*1.5,.16,{v:.05,at:i*.075})});const e=run.length*.075;[0,2,3,5].forEach(n=>tone(note_(n,t>3?523:392),.35+t*.16,{type:t>3?'square':'triangle',v:t>4?.1:t>3?.055:.08,at:e,hold:.12+t*.08}))},
  tick:i=>tone(760+i*22,.03,{v:.035}),coin:()=>{tone(988,.05,{v:.06});tone(1319,.16,{v:.06,at:.05})},lose:()=>{tone(330,.18,{type:'triangle',v:.12});tone(247,.34,{type:'triangle',v:.12,at:.15})},
  whoosh:()=>hiss(.24,{f:500,to:3200,v:.12,kind:'bandpass'}),
  // a card destroyed in Warot, from a soft puff to a cannon
  puff:p=>{hiss(.12+p*.02,{f:2600,to:700,v:.24+p*.02});tone(430-p*18,.1,{type:'triangle',v:.24,to:190})},
  crack:p=>{hiss(.2+p*.02,{f:5200,to:500,v:.2+p*.01});tone(170,.2,{type:'triangle',v:.26,to:60});[900,640,430].forEach((f,i)=>tone(f,.07,{v:.045,at:i*.035,to:f*.6}))},
  boom:p=>{tone(110,.75+p*.12,{type:'triangle',v:.5,to:26});tone(62,.5,{v:.09,to:30});hiss(.18,{f:6000,to:900,v:.3});hiss(.7+p*.2,{f:2400+p*500,to:70,v:.36,at:.04});for(let i=0;i<4+p*2;i++)hiss(.05,{f:1500+Math.random()*2500,v:.09,kind:'bandpass',at:.25+i*.07+Math.random()*.04});[0,1,2].slice(0,p).forEach(i=>tone([392,330,247][i],.3,{v:.06,at:.1+i*.12,to:[370,311,196][i]}))},
  ace:()=>{[1245,1865,2490].forEach((f,i)=>tone(f,.34,{v:.055,at:i*.03,to:f*.94}));hiss(.28,{f:7000,to:2500,v:.2,kind:'highpass'});tone(150,.3,{type:'triangle',v:.34,to:44})},
  // cards off and onto the piles
  draw:i=>{hiss(.13,{f:1300,to:5200,v:.24,kind:'bandpass'});hiss(.035,{f:4200,to:1800,v:.16,kind:'bandpass',at:.11});tone(note_(Math.min(i,9),262),.07,{type:'triangle',v:.05,at:.02})},
  settle:i=>{hiss(.05,{f:900,to:300,v:.2});tone(170,.06,{type:'triangle',v:.16,to:90});tone(note_(Math.min(i,9),392),.06,{type:'triangle',v:.045})},
  // a Warot attack: w and q run from 0, light, to 1, heavy
  swing:w=>{hiss(.14+w*.34,{f:900-w*560,to:3400-w*1500,v:.18+w*.13,kind:'bandpass'});if(w>.5)tone(70,.3+w*.2,{type:'triangle',v:.16*w,to:150})},
  clash:q=>{tone(210-q*110,.1+q*.5,{type:'triangle',v:.26+q*.28,to:60-q*32});hiss(.05+q*.16,{f:3800-q*1500,to:240,v:.24+q*.16});[1180,1770,2510].forEach((f,i)=>tone(f*(1-q*.42),.06+q*.34,{v:.05-i*.012,at:.004,to:f*(1-q*.42)*.97}));if(q>.55){tone(48,.55,{v:.12*q,to:30});hiss(.5*q,{f:700,to:80,v:.22*q,at:.07})}},
  gather:n=>{hiss(.4,{f:500,to:4200,v:.17,kind:'bandpass'});for(let i=0;i<6;i++)tone(note_(i*1.5|0,294),.07,{type:'triangle',v:.055+i*.01,at:.05+i*.06})},
  built:()=>{hiss(.05,{f:1200,to:300,v:.2});tone(150,.09,{type:'triangle',v:.2,to:70});[784,1175].forEach((f,i)=>tone(f,.16,{type:'triangle',v:.07,at:i*.05}))},
  scorch:i=>{hiss(.3,{f:700,to:3200,v:.13,kind:'bandpass'});tone(220-i*9,.3,{type:'triangle',v:.09,to:330-i*9})},
  burnt:i=>{hiss(.26,{f:3600-i*200,to:200,v:.26});tone(180-i*10,.26,{type:'triangle',v:.28,to:44})},
  turn:i=>{hiss(.04,{f:3400-i*200,to:1500,v:.17,kind:'bandpass'});tone(note_(i,392),.06,{type:'triangle',v:.09})},
  crown:()=>{tone(130,.3,{type:'triangle',v:.4,to:50});hiss(.1,{f:1800,to:300,v:.24});[1047,1319,1568,2093].forEach((f,i)=>tone(f,.5-i*.05,{type:'triangle',v:.09,at:.03+i*.07}))},
  rise:()=>{for(let i=0;i<7;i++)tone(note_(i,330),.06,{v:.03+i*.006,at:i*.045});hiss(.33,{f:400,to:3600,v:.12,kind:'bandpass'})},
  poof:()=>{hiss(.34,{f:3000,to:260,v:.36});tone(240,.24,{type:'triangle',v:.34,to:60});[523,659,784,1047].forEach((f,i)=>tone(f,.2,{type:'triangle',v:.07,at:.05+i*.04}));setTimeout(()=>SND.joker(),190/FEEL.speed)},
  defeat:big=>{const n=big?[147,139,110]:[196,165];n.forEach((f,i)=>{tone(f,big?.9:.4,{type:'triangle',v:.3,at:i*(big?.34:.17),to:f*.97});tone(f/2,big?1:.4,{v:.05,at:i*(big?.34:.17)})});hiss(big?.8:.3,{f:900,to:70,v:big?.34:.2});tone(60,big?1.1:.4,{type:'triangle',v:.4,to:26})},
  joker:()=>[494,440,392,311].forEach((f,i)=>tone(f,i===3?.4:.11,{v:.13,at:i*.12,to:i===3?208:f*.96}))};

// ---------- pixel particles on one low-resolution canvas ----------
let bits=[],rings=[],mends=[],CV,CX,PX=3,looping=false;
const MARK={swords:['..#..','.###.','#####','.###.','..#..'],cups:['.###.','#####','#####','#####','.###.'],pentagrams:['..#..','#####','.###.','.###.','#...#'],wands:['..#..','..#..','#####','..#..','..#..'],crown:['#.#.#','#.#.#','#####','#####','.....']};
function fxCanvas(){if(!CV){CV=document.createElement('canvas');CV.id='fx';document.body.append(CV);CX=CV.getContext('2d')}const p=Math.max(2,Math.round(U*.3)),w=Math.ceil(innerWidth/p),h=Math.ceil(innerHeight/p);if(CV.width!==w||CV.height!==h){PX=p;CV.width=w;CV.height=h}}
function burst(x,y,{n=12,colors=['#fbf1de'],speed=2.4,up=1,mark=null,g=.12,life=34,size=2,spread=0}={}){const k=fxLevel();if(!k)return;fxCanvas();n=Math.round(k===1?n*.35:n);for(let i=0;i<n&&bits.length<700;i++){const a=Math.random()*6.283,s=speed*(.35+Math.random()*.8);bits.push({x:x/PX+(Math.random()-.5)*spread/PX,y:y/PX,vx:Math.cos(a)*s,vy:Math.sin(a)*s-up,g,t:0,life:life*(.6+Math.random()*.6),c:colors[i%colors.length],s:1+(Math.random()*size|0),m:mark&&Math.random()<.45?MARK[mark==='any'?S[Math.random()*4|0]:mark]:null})}loop()}
function ring(x,y,c,r=60,w=2){if(fxLevel()<2)return;fxCanvas();rings.push({x:x/PX,y:y/PX,c,r,w,t:0});loop()}
function rain(ms,colors){if(fxLevel()<2)return;const end=performance.now()+ms,go=()=>{if(performance.now()>end||FEEL.skip)return;burst(Math.random()*innerWidth,-8,{n:3,colors,speed:.7,up:-1.4,mark:'any',g:.05,life:130,size:3,spread:120});setTimeout(go,45)};go()}
function loop(){if(looping)return;looping=true;let last=performance.now();const f=now=>{const d=Math.min(3,(now-last)/16.7);last=now;CX.clearRect(0,0,CV.width,CV.height);
  rings=rings.filter(r=>(r.t+=d/22)<1);for(const r of rings){const q=1-(1-r.t)**3,R=q*r.r,n=Math.ceil(R*5)+8;CX.fillStyle=r.c;const w=Math.max(1,Math.round(r.w*(1-r.t)*2));for(let i=0;i<n;i++){const a=i/n*6.283;CX.fillRect(Math.round(r.x+Math.cos(a)*R),Math.round(r.y+Math.sin(a)*R),w,w)}}
  bits=bits.filter(b=>(b.t+=d)<b.life);for(const b of bits){b.x+=b.vx*d;b.y+=b.vy*d;b.vy+=b.g*d;b.vx*=.985**d;if(b.t>b.life*.75&&(b.t|0)%2)continue;CX.fillStyle=b.c;const x=Math.round(b.x),y=Math.round(b.y);if(b.id){b.vx*=.955**d;b.vy*=.955**d}if(b.f){const c=Math.cos(b.t*b.f+b.p),w=Math.max(1,Math.round(Math.abs(c)*b.s));if(b.vy>1)b.vy*=.95**d;b.vx+=Math.sin(b.t*.05+b.p)*.012*d;CX.globalAlpha=c<0?.72:1;CX.fillRect(x-(w>>1),y,w,2);CX.globalAlpha=1}else if(b.m)b.m.forEach((l,j)=>[...l].forEach((v,i)=>v==='#'&&CX.fillRect(x+i-2,y+j-2,1,1)));else CX.fillRect(x,y,b.s,b.s)}
  if(mends.length)drawMends(now);
  if(aim)drawAim(now);
  if(bits.length||rings.length||mends.length||aim)requestAnimationFrame(f);else{looping=false;CX.clearRect(0,0,CV.width,CV.height)}};requestAnimationFrame(f)}
// ---------- the attack arrow: a dashed line that arcs up off the table, thicker where it is nearer to you, with its shadow below ----------
let aim=null;
function aimAt(a,b,c){if(!a||!b)return;aim=null;aimTo(mid(a),mid(b),c,1,b)}
// p and q: screen points. z: size, 1 to attack, about half to place a card. to: what it points at, if anything
function aimTo(p,q,c,z=1,to=null){fxCanvas();const fresh=!aim||aim.c!==c;aim={x0:p[0]/PX,y0:p[1]/PX,x1:q[0]/PX,y1:q[1]/PX,c,z,to,t:fresh?performance.now():aim.t};if(fresh)SND.riffle(6);loop()}
function aimOff(){aim=null}
function drawAim(now){const {x0,y0,x1,y1,c,t,z}=aim,len=Math.max(1,Math.hypot(x1-x0,y1-y0)),thick=h=>Math.round((2+h*3.4)*(z<1?.62:1)),head=10*(z<1?.62:1);if(len<9)return;const grow=still.matches?1:Math.min(1,(now-t)/140),lift=(len*.34+10)*(z<1?.6:Math.min(1,len/50)),flat=Math.abs(x1-x0)/(len*.4||1),side=(x1-x0)*.1+(flat<1?len*(z<1?.13:.3)*(1-flat):0),run=still.matches?0:(now-t)/38,n=Math.ceil(len*2.2),D=z<1?7:10;
  const pt=k=>{const h=Math.sin(Math.PI*k);return[x0+(x1-x0)*k+side*h,y0+(y1-y0)*k-lift*h,h]},put=(x,y,w,f)=>{CX.fillStyle=f;CX.fillRect(Math.round(x-w/2),Math.round(y-w/2),w,w)};
  const end=.93*grow,on=k=>((k*len-run)%D+D)%D<D*.58;
  for(let i=0;i<n;i+=2){const k=i/n;if(k<end&&on(k))put(x0+(x1-x0)*k,y0+(y1-y0)*k+2,2,'rgba(0,0,0,.4)')}
  for(const[o,f]of[[1,'#0a0810'],[0,c]])for(let i=0;i<n;i++){const k=i/n;if(k>end||!on(k))continue;const[x,y,h]=pt(k),w=thick(h);put(x+o,y+o*Math.ceil(w/2),w+o,f)}
  for(let i=0;i<n;i++){const k=i/n;if(k>end||!on(k))continue;const[x,y,h]=pt(k),w=thick(h);if(w>3)put(x-1,y-w/2+1,1,'#fbf1de')}
  const[ax,ay]=pt(end),[bx,by]=pt(end-.05),an=Math.atan2(ay-by,ax-bx),bob=still.matches?0:Math.sin(now/110)*1.2;for(const[o,f]of[[1.6,'#0a0810'],[0,c]])for(let d=0;d<head;d+=.5)for(let q=-d*.8;q<=d*.8;q+=.5)put(ax+Math.cos(an)*(head*.7+bob-d)-Math.sin(an)*q+o*.6,ay+Math.sin(an)*(head*.7+bob-d)+Math.cos(an)*q+o,1,f)}

// ---------- a card destroyed ----------
// 2 to 5 puff, 6 to 10 crack, J Q K go off like a cannon. Aces ring like glass, a Joker just laughs
function blowUp(c,x,y,size){const v=c.j?0:c.r==='A'?1:R.indexOf(c.r)+2,ink=c.j?'#c51108':red(c)?'#c51108':'#3a3542',base=['#fbf1de','#fbf1de',ink],sp=size*.7,m=c.j?null:c.s;
  if(v===0){SND.joker();burst(x,y,{n:22,colors:['#fbf1de','#c51108','#f2b632'],speed:1.8,up:1.6,life:40,spread:sp});return}
  if(v===1){SND.ace();shake(2.4);ring(x,y,'#fbf1de',52,2);ring(x,y,'#7fd6c2',34);burst(x,y,{n:70,colors:['#fbf1de','#7fd6c2','#cfc8dc',ink],speed:4,up:1.4,life:44,size:2,spread:sp});return}
  if(v<6){SND.puff(v-2);burst(x,y,{n:12+v*4,colors:base,speed:1.3+v*.12,up:.8,life:24+v,size:2,spread:sp});return}
  if(v<11){const p=v-6;SND.crack(p);shake(1+p*.3);ring(x,y,'#fbf1de',22+p*5);burst(x,y,{n:44+p*9,colors:base,speed:2.7+p*.2,up:1.2,mark:m,life:38+p*2,size:3,spread:sp});return}
  const p=v-10,r=FEEL.run,again=(ms,f)=>setTimeout(()=>r===FEEL.run&&f(),ms);SND.boom(p);shake(3+p*.9);ring(x,y,'#fbf1de',60+p*16,3);ring(x,y,'#ff7f32',40+p*10,4);
  burst(x,y,{n:120+p*25,colors:[...base,'#ff7f32','#f2b632'],speed:4.4+p*.6,up:1.8,mark:m,life:58+p*8,size:5,spread:sp});burst(x,y,{n:4+p*4,colors:['#f2b632'],speed:3,up:3.4,mark:'crown',life:80});
  again(110,()=>{ring(x,y,'#ff4f3a',80+p*20,2);burst(x,y,{n:50,colors:['#ff7f32','#ff4f3a','#6b6474'],speed:2.6,up:.6,life:60,size:4,spread:size*1.4})});if(p>1)again(230,()=>burst(x+(Math.random()-.5)*size,y,{n:40,colors:['#f2b632','#ff7f32'],speed:3,life:40,size:3}))}
// a Joker going off
function poof(x,y,size){SND.poof();shake(2.6);ring(x,y,'#fbf1de',70,3);ring(x,y,'#c51108',46,2);burst(x,y,{n:60,colors:['#fbf1de','#cfc8dc','#fbf1de','#8d8699'],speed:2.6,up:.8,life:38,size:5,spread:size*1.3,g:-.01});burst(x,y,{n:34,colors:['#c51108','#f2b632'],speed:4,up:1.4,mark:'any',life:52,size:3})}
// the side of the screen that lost a card flashes red: the top for the opponent, the bottom for you
function redSide(s,c){const k=fxLevel();if(!k)return;const v=c.j?2:c.r==='A'?11:R.indexOf(c.r)+2,e=document.createElement('div');e.className='red '+(s?'top':'low');e.style.setProperty('--a',(k===1?.35:1)*(.5+v/26));e.style.height=(16+v*1.1)+'vh';document.body.append(e);setTimeout(()=>e.remove(),700)}
// ---------- the piles: a real stack in 3D, as tall as the number of cards in it ----------
// box: where it goes. n: how many cards. top, under: pictures of the first two. messy: thrown there rather than squared up
const TILT={x:40,z:0};
function stackUp(box,n,top,under,messy){const key=n+top+under+U;if(!box||box._k===key)return;box._k=key;const k=n<2?0:Math.min(13,Math.ceil(n/4)),lean=i=>messy?((i*47)%13-6)*.4:0,z=i=>`translateZ(calc(${(i*.03).toFixed(2)}*var(--pw)*var(--u)))`;
  box.innerHTML=`<span class="p3">${n?Array.from({length:k},(_,i)=>`<i class="ly" style="transform:${z(i)} rotateZ(${lean(i)}deg)">${i===k-1?`<img src="${under||top}" alt="">`:''}</i>`).join('')+`<i class="sh" style="--z:${(k*.03).toFixed(2)}"></i><i class="top" style="--z:${(k*.03).toFixed(2)}"><img src="${top}" alt=""></i>`:'<i class="slot"></i>'}<i class="spot" style="transform:${z(k+1)}"><u></u><u></u><u></u><u></u></i></span>`}
const corners=spot=>$$('u',spot).map(e=>{const r=e.getBoundingClientRect();return[r.left,r.top]}),centre=q=>[(q[0][0]+q[3][0])/2,(q[0][1]+q[3][1])/2],span=q=>Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]);
// where a card in the fan is on screen right now: middle, width and lean
const pose=c=>{const[x,y]=mid(c.el);return{x,y,w:c.el.offsetWidth*(c.sc||1),a:(c.a||0)*57.3}};
const frames=(f,n=18)=>Array.from({length:n+1},(_,i)=>f(i/n)),mix=(a,b,k)=>a+(b-a)*k,soft=k=>k*k*(3-2*k),bez=(a,b,c,k)=>(1-k)*(1-k)*a+2*k*(1-k)*b+k*k*c;
// list: cards to bring in, each already in its place (el), leaning a and scaled sc. They start on the pile and come down into place
async function drawIn(list,spot,each,gap=105){const on=fxLevel()&&spot,sp=FEEL.speed;
  if(on){const q=corners(spot),[px,py]=centre(q),pw=span(q);list.forEach((c,i)=>{const e=c.el;if(!e?.isConnected)return;e.style.visibility='';const tr=e.style.transition;e.style.transition='none';const[x,y]=mid(e),w=e.offsetWidth*(c.sc||1),a=-(c.a||0),sc=c.sc||1,X=((px-x)*Math.cos(a)-(py-y)*Math.sin(a))/sc,Y=((px-x)*Math.sin(a)+(py-y)*Math.cos(a))/sc;e.style.transition=tr;
    const img=$('img',e),up=Math.min(Y,0)-(c.flat?6:15)*U/sc,s0=pw/w;let back=null;if(!c.flat){back=document.createElement('img');back.src=PLAY(G+'/back');back.alt='';back.className='bkf';e.append(back)}
    const f=add=>k=>{const m=soft(k),turn=c.flat?0:180*(1-soft(Math.min(1,Math.max(0,(k-.12)/.5))));return{opacity:1,transform:`translate(${bez(X,X*.42,0,m)}px,${bez(Y,up,0,m)}px) perspective(${90*U}px) rotateX(${TILT.x*(1-soft(Math.min(1,k*2)))}deg) rotateZ(${mix(TILT.z,0,Math.min(1,k*1.6))}deg) rotateY(${turn+add}deg) scale(${mix(s0,1,m)+Math.sin(Math.PI*k)*.16})`}};
    const o={duration:540/sp,delay:i*gap/sp,fill:'backwards'},kf=add=>{const l=frames(f(add));l[0].opacity=0;l[0].offset=0;l.splice(1,0,{...l[0],opacity:1,offset:.001});return l};
    if(e.parentNode.id==='fan'){const z=e.style.zIndex}
    img.animate(kf(0),o);if(back)back.animate(kf(180),o).onfinish=()=>back.remove()})}
  for(let i=0;i<list.length;i++){each?.();SND.draw(i);const r=FEEL.run;setTimeout(()=>r===FEEL.run&&SND.settle(i),(on?500:60)/sp);await nap(on?gap:60)}await nap(on?430:80)}
// a card thrown from p onto a pile, spinning once on the way
function throwTo(pic,p,spot,i=0){if(!fxLevel()||!spot){return nap(80)}const q=corners(spot),[x,y]=centre(q),pw=span(q),e=document.createElement('img');e.src=pic;e.alt='';e.className='fly';e.style.cssText=`left:${p.x-p.w/2}px;top:${p.y-p.w*.7}px;width:${p.w}px`;document.body.append(e);SND.swing(.12);
  const dx=x-p.x,dy=y-p.y,ms=440;e.animate(frames(k=>{const m=soft(k);return{transform:`translate(${mix(0,dx,m)}px,${bez(0,Math.min(0,dy)-16*U,dy,m)}px) perspective(${90*U}px) rotateX(${TILT.x*soft(k)}deg) rotateZ(${mix(p.a,TILT.z-360,m)}deg) scale(${mix(1,pw/p.w,m)+Math.sin(Math.PI*k)*.12})`}}),{duration:ms/FEEL.speed,fill:'forwards'});const r=FEEL.run;setTimeout(()=>e.remove(),ms/FEEL.speed+20);return nap(ms)}

// ---------- a destroyed card comes back together on the discard pile ----------
// A few bigger pieces are thrown out with the explosion. They hang for a moment, then fly to the pile and the card is there again
let PIECE=0;function pieces(c,x,y,size){const k=fxLevel();if(!k)return 0;fxCanvas();const id=++PIECE,v=c.j?.35:heft(c),n=Math.round((7+v*9)*(k===1?.6:1)),ink=red(c)?'#c51108':'#5a5363';for(let i=0;i<n;i++){const a=(i+Math.random()*.7)/n*6.283,s=(1.5+v*2.6)*(.65+Math.random()*.6);bits.push({x:x/PX+Math.cos(a)*size*.2/PX,y:y/PX+Math.sin(a)*size*.25/PX,vx:Math.cos(a)*s,vy:Math.sin(a)*s-.5,g:.015,t:0,life:9999,c:i%3?'#fbf1de':ink,s:3,id})}loop();return id}
async function mend({x,y,spot,to,id}){const lv=fxLevel();if(!lv||!spot&&!to)return;const q=spot?corners(spot):null,[X,Y]=q?centre(q):to,w=q?span(q):20,sp=FEEL.speed,t0=performance.now(),mine=bits.filter(b=>b.id===id);bits=bits.filter(b=>b.id!==id);SND.gather();
  mine.forEach((b,i)=>mends.push({x:b.x,y:b.y,X:(X+(Math.random()-.5)*w*.5)/PX,Y:(Y+(Math.random()-.5)*w*.5)/PX,c:b.c,a:t0+(i/mine.length*130)/sp,l:300/sp,s:(i%2?1:-1)*(10+Math.random()*16)}));loop();await nap(440);
  if(spot){SND.built();ring(X,Y,'#fbf1de',w/PX*.8);burst(X,Y,{n:8,colors:['#fbf1de','#b98aff'],speed:1.4,up:.6,life:16,spread:w*.8})}}
function drawMends(now){mends=mends.filter(m=>now<m.a+m.l);for(const m of mends){const at=k=>{const e=k*k*(1.6-.6*k),b=Math.sin(Math.PI*e)*m.s,dx=m.X-m.x,dy=m.Y-m.y,L=Math.hypot(dx,dy)||1;return[m.x+dx*e-dy/L*b,m.y+dy*e+dx/L*b]},k=Math.max(0,(now-m.a)/m.l);CX.fillStyle=m.c;for(let j=0;j<3;j++){const[x,y]=at(Math.max(0,k-j*.045)),s=3-j;CX.fillRect(Math.round(x),Math.round(y),s,s)}}}
// a card put down on the table: it comes from p, turns level and lands with a knock
function putDown(e,p,c){const img=$('img',e);if(!img||!p||!fxLevel()){SND.land(.7);return}const[x,y]=mid(e),w=e.offsetWidth,ms=290;e.style.zIndex=21;SND.flick(1);
  img.animate(frames(k=>{const m=k**1.5,h=Math.sin(Math.PI*k);return{transform:`translate(${mix(p.x-x,0,m)}px,${mix(p.y-y,0,m)-h*4*U}px) perspective(${70*U}px) rotateX(${-14*h}deg) rotateZ(${mix(p.a||0,0,m)}deg) scale(${mix(p.w/w,1,m)+h*.22})`}}),{duration:ms/FEEL.speed});
  const r=FEEL.run;setTimeout(()=>{if(r!==FEEL.run||!e.isConnected)return;e.style.zIndex='';SND.thud(1,.75);shake(.7);ripple($('#field'),e,c,.7)},ms/FEEL.speed)}
// ---------- winning and losing ----------
// win: true, false, or null when nobody wins. big: the whole game, not only a round. stay: keep it up, with a Next button
const CROWN='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB0AAAAVCAYAAAC6wOViAAAA2ElEQVR4XuWV3Q3CMAyEaVUxAGMgBmAYxmMYBkCMwQC8gBLJlXvYsa/89KHfU9XWd7bjJN2GZL/bPjHkdn90jMzA/Cxczofx+Xi60hLDNzJvYenXSj/NPAL1+yhAY2Vd8N57pE1FWGetu8QYV1McBk8ADa3BanVGfHocdxHWxtkqrBhMtPjV/WW1Dqv3qtS0YuRbMa3ttTa3NskY4i6wYsSnOUhZMySKC6c3EmANCxPTOUdaBtQdTdlDm0Xrh+39BZMrKbsf56Arfbva2MHJ4K7pP1nPmi7CC9FPY2IL9MahAAAAAElFTkSuQmCC';let ENDT=0;function endShow({win,big,sub='',stay=false,y,done}){$('#end')?.remove();clearTimeout(ENDT);bits=bits.filter(b=>!b.f);const k=fxLevel(),d=MODE==='desk',l=MODE==='land',text=win===null?'No winner':big?(win?'Victory':'Defeat'):win?'Round won':'Round lost',e=document.createElement('div');
  e.id='end';e.className=(win===null?'even':win?'win':'loss')+(big?' big':'')+(k===1?' calm':k?'':' plain');const size=big?(d?17:l?12:12.5):win?(d?15.5:l?11:15):(d?10.5:l?7.6:8.2),two=win&&!big&&MODE==='port',rnd=(a,b)=>(a+Math.random()*(b-a)).toFixed(2);e.style.setProperty('--s',size);e.style.setProperty('--y',y);
  e.innerHTML=(win===false?'<div class="glare"><i></i><i></i><i></i><i></i></div>':'')+`<div class="word" aria-label="${text}">${[...text].map((c,i)=>c===' '&&two?'<em></em>':`<span style="--i:${i};--d:${rnd(1.5,2.5)}s;--w:-${rnd(0,3)}s;--a:${rnd(9,17)}deg;--v:${i%2?'reverse':'normal'}"><b>${c===' '?'&nbsp;':c}</b></span>`).join('')}</div>${win&&big?`<div class="halo"></div><img class="crown" src="${CROWN}" alt="A crown">`:''}<div class="sub">${sub}</div>`+(stay?'<button id="nx">Next</button>':'');stage.append(e);
  const r=FEEL.run,later_=(f,ms)=>setTimeout(()=>r===FEEL.run&&e.isConnected&&f(),ms/FEEL.speed),sp=$$('.word span',e),cy=()=>mid($('.word',e))[1];
  if(k){if(win)sp.forEach((s,i)=>{s.animate([{transform:`translateY(${-size*.9*U}px) scale(1.7,.6)`,opacity:0},{transform:'translateY(0) scale(.86,1.16)',opacity:1,offset:.6},{transform:'none'}],{duration:260/FEEL.speed,delay:i*(big?75:40)/FEEL.speed,fill:'backwards',easing:'ease-in'});if(big)later_(()=>{SND.land(.5);SND.pop(i+2,.8);shake(.8)},150+i*75)});
    else $('.word',e).animate([{transform:'translate(-50%,-50%) scale(1.9)',opacity:0},{transform:'translate(-50%,-50%) scale(1)',opacity:1}],{duration:(big?420:260)/FEEL.speed,easing:'cubic-bezier(.7,0,1,.6)'})}
  if(win){const pal=['#f2b632','#ff4f9a','#7fd6c2','#fbf1de','#6aa7ff','#ff7f32'];later_(()=>{SND.win(big?5:3);const n=big?90:34;for(const x of[.06,.94])confetti(innerWidth*x,innerHeight*.72,n,pal,x<.5?1:-1);if(big)ring(innerWidth/2,cy(),'#f2b632',120,3)},big?sp.length*75+120:120);if(big){later_(()=>{for(const x of[.2,.8])confetti(innerWidth*x,innerHeight*.8,60,pal,x<.5?.4:-.4)},1300);later_(()=>rainPaper(2600,pal),900)}else later_(()=>rainPaper(700,pal),250)}
  else if(win===false){later_(()=>{SND.defeat(big);shake(big?4.5:1.8);if(big)redSide(0,{s:'cups',r:'K'});burst(innerWidth/2,cy(),{n:big?60:20,colors:['#c51108','#7a0b0b','#ff4a3d'],speed:big?3.4:2,up:.4,life:big?70:34,size:3,spread:size*3*U})},big?400:240)}
  else later_(()=>SND.lose(),60);
  if(win&&big&&k){const cr=$('.crown',e),t0=sp.length*75+260;cr.animate([{transform:`translate(-50%,${-60*U}px) rotate(-16deg)`,easing:'cubic-bezier(.6,0,1,.7)'},{transform:'translate(-50%,0) scale(1.12,.84)',offset:.55},{transform:`translate(-50%,${-2.6*U}px) rotate(3deg)`,offset:.75},{transform:'translate(-50%,0)'}],{duration:620/FEEL.speed,delay:t0/FEEL.speed,fill:'backwards'});later_(()=>{const[x,y,q]=mid(cr);SND.crown();shake(3);ring(x,y,'#f2b632',90,3);burst(x,q.bottom,{n:50,colors:['#f2b632','#ffe68f','#fbf1de'],speed:3.6,up:1,life:44,size:3,spread:q.width});$('.word',e).animate([{scale:1},{scale:'1.05 .88'},{scale:1}],{duration:200})},t0+341);const glint=()=>{if(r!==FEEL.run||!e.isConnected)return;const[x,y,q]=mid(cr);burst(q.left+Math.random()*q.width,q.top+Math.random()*q.height,{n:3,colors:['#fff6d8'],speed:.7,up:.3,life:20,size:2});setTimeout(glint,200)};later_(glint,t0+800)}
  if(stay)$('#nx',e).onclick=()=>{e.remove();done?.()};else ENDT=setTimeout(()=>{e.animate([{opacity:1},{opacity:0}],{duration:260,easing:'steps(5)'}).onfinish=()=>e.remove()},(big?6000:2700)/FEEL.speed)}
// ---------- a defeat: the cards left in the hand are destroyed, one after another ----------
// each(c): called as a card is gone, so the game can put it on the discard pile. all: Tarots go too
async function burnHand({each,all=false,spot=null}={}){const gone=fan.cards.filter(c=>all||c.kind!=='x'),els=gone.map(c=>c.el?.isConnected?[c,c.el.cloneNode(true)]:null).filter(Boolean).sort((a,b)=>a[1].style.zIndex-b[1].style.zIndex);
  const box=document.createElement('div');box.className='burn';els.forEach(([,e])=>{e.classList.remove('sel','held');box.append(e)});stage.append(box);fan.cards=fan.cards.filter(c=>!gone.includes(c));fan.up=false;fan.hot=-1;fan.held=null;drawFan();
  if(!fxLevel()){box.remove();gone.forEach(c=>each?.(c));return}
  await nap(850);const ends=[];for(let i=0;i<els.length&&box.isConnected;i++){const[c,e]=els[i];SND.scorch(i);
    // it is dragged up out of the hand, shaking and burning red
    e.style.zIndex=50+i;const t0=e.style.transform,rise=6.5*U;e.animate(frames(k=>({transform:`translate(${(Math.random()-.5)*k*1.6*U}px,${-rise*soft(Math.min(1,k*1.5))+(Math.random()-.5)*k*U}px) ${t0}`,filter:`brightness(${1-.42*k}) sepia(${Math.min(1,k*2)}) saturate(${1+6*k}) hue-rotate(${-44*Math.min(1,k*2)}deg)`}),12),{duration:340/FEEL.speed,fill:'forwards'});
    ends.push((async()=>{await nap(340);if(!box.isConnected)return;const q=e.getBoundingClientRect(),x=q.left+q.width/2,y=Math.min(q.top+q.height*.42,innerHeight-2*U),w=M.fan.W*U;e.style.visibility='hidden';SND.burnt(i);shake(1.6);ring(x,y,'#ff4a3d',26,2);burst(x,y,{n:26,colors:['#ff4a3d','#c51108','#7a0b0b','#fbf1de','#ff7f32'],speed:2.8,up:1.6,life:40,size:4,spread:w*.7});
      const sp=typeof spot==='function'?spot():spot;if(sp&&c.kind!=='x'){const id=pieces(c,x,y,w*.8);await nap(240);await mend({x,y,spot:sp,id})}each?.(c)})());await nap(190)}
  await Promise.all(ends);box.remove()}
// paper that flutters down: thrown up from a side, or falling from above
function confetti(x,y,n,colors,dir){const k=fxLevel();if(!k)return;fxCanvas();n=Math.round(k===1?n*.3:n);const h=innerHeight/PX/300;for(let i=0;i<n&&bits.length<900;i++){const s=(3+Math.random()*5)*h;bits.push({x:x/PX,y:y/PX,vx:dir*s*(.25+Math.random()*.75),vy:-s*(.9+Math.random()*.7),g:.075*h,t:0,life:130+Math.random()*90,c:colors[i%colors.length],s:3,f:.12+Math.random()*.16,p:Math.random()*6})}loop()}
function rainPaper(ms,colors){if(!fxLevel())return;const end=performance.now()+ms,r=FEEL.run,go=()=>{if(performance.now()>end||r!==FEEL.run)return;fxCanvas();for(let i=0;i<(fxLevel()===1?1:3);i++)bits.push({x:Math.random()*CV.width,y:-4,vx:(Math.random()-.5)*.8,vy:.5+Math.random()*.6,g:.012,t:0,life:200+Math.random()*90,c:colors[Math.random()*colors.length|0],s:3,f:.1+Math.random()*.14,p:Math.random()*6});loop();setTimeout(go,45)};go()}
function shake(p){if(fxLevel()<2||FEEL.skip)return;let n=9,q=p;const r=FEEL.run,go=()=>{if(r!==FEEL.run||n--<=0){stage.style.translate='';return}const a=Math.random()*6.283;stage.style.translate=`${Math.round(Math.cos(a)*q)*PX}px ${Math.round(Math.sin(a)*q)*PX}px`;q*=.72;setTimeout(go,32)};fxCanvas();go()}
const mid=e=>{const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,r]};
const kick=(e,by=1.18,ms=170)=>fxLevel()&&e.animate([{scale:1},{scale:by,offset:.3},{scale:1}],{duration:ms/FEEL.speed,easing:'ease-out'});
function float(x,y,text,cls='',big=1){const e=document.createElement('div');e.className='float '+cls;e.textContent=text;e.style.left=x+'px';e.style.top=y+'px';e.style.fontSize=`calc(${2.6*big}*var(--f))`;document.body.append(e);e.animate([{transform:'translate(-50%,0) scale(.4)',opacity:1},{transform:'translate(-50%,-90%) scale(1.15)',opacity:1,offset:.25},{transform:'translate(-50%,-120%) scale(1)',opacity:1,offset:.75},{transform:'translate(-50%,-170%) scale(1)',opacity:0}],{duration:640/FEEL.speed,easing:'steps(9)'}).onfinish=()=>e.remove()}

// ---------- the scoring show ----------
// h: a played hand with its breakdown. from: card -> where it was on screen. target: finds where it belongs on the table
async function perform(h,{color='#f2b632',from=new Map(),target=null}={}){
  const d=MODE==='desk',l=MODE==='land',tier=TIER[h.type],heat=HEAT[tier],L=document.createElement('div');L.id='show';L.className='t'+tier;stage.append(L);FEEL.on=true;FEEL.skip=false;$('#cols').classList.add('hush');
  const all=[...h.cards,...h.tarots.map(t=>({t}))],n=all.length,w=d?13:l?8.6:9.4,most=d?86:l?64:48,gap=n<2?0:Math.min(w*1.1,(most-w)/(n-1)),cx=M.w/2,cy=T.top+(HH-T.low-T.top)*(l?.45:.43),sr=stage.getBoundingClientRect(),ch=w*1.4;
  L.innerHTML=`${tier>2&&fxLevel()>1?'<div class="rays"></div>':''}<div class="sname" style="top:calc(${cy-ch/2-(d?6.4:l?4.6:6)}*var(--u))">${h.type}</div><div class="stot" style="top:calc(${cy+ch/2+(d?1.6:l?.8:1.4)}*var(--u))">0</div>`+
    all.map((c,i)=>`<div class="sc" style="${at(cx-w/2+(i-(n-1)/2)*gap,cy-ch/2,c.t!=null?w*.8485:w)}z-index:${i+2}">${c.t!=null?tarot(by(c.t),{game:'taroker',band:false},'--w:100%'):`<img src="${src(c)}" alt="${label(c)}" style="width:100%">`}</div>`).join('');
  const el=$$('.sc',L),name=$('.sname',L),tot=$('.stot',L),rays=$('.rays',L);if(rays)rays.style.cssText=`top:calc(${cy}*var(--u));--h:${heat}`;name.style.color=heat;name.style.opacity=tot.style.opacity=0;el.forEach(e=>e.style.opacity=0);let sum=0;
  const add=(k,q=1)=>{sum+=k;tot.textContent=sum;tot.style.fontSize=`calc(${(4.6+Math.min(sum,90)*.07)*(d?1:.8)}*var(--f))`;kick(tot,1+.16*q)};
  // 1. what the hand is, and a total of nothing yet
  name.style.opacity=tot.style.opacity=1;name.animate([{transform:'translateX(-50%) scale(2.1)',opacity:0},{transform:'translateX(-50%) scale(.94)',opacity:1,offset:.7},{transform:'translateX(-50%) scale(1)'}],{duration:190/FEEL.speed,easing:'steps(6)'});SND.land(.6);if(tier>1)SND.ready(tier);await nap(170+tier*40);
  // 2. each card flies up, thuds down, sends a ripple out from under itself and adds its points
  const fall=290,slamDown=async(i,wait)=>{await nap(wait);const e=el[i],r=e.getBoundingClientRect(),a=from.get(all[i].t??all[i]),dx=a?a.left+a.width/2-r.left-r.width/2:0,dy=a?a.top+a.height/2-r.top-r.height/2:innerHeight*.45,c=h.cards[i];e.style.opacity=1;SND.flick(.8);
    e.animate([{transform:`translate(${dx}px,${dy}px) scale(${a?a.width/r.width:.8}) rotate(${(i-n/2)*4}deg)`,easing:'cubic-bezier(.2,.7,.4,1)'},{transform:`translate(0,${-2.6*U}px) scale(1.6) rotate(${i%2?3:-3}deg)`,offset:.62,easing:'cubic-bezier(.7,0,1,.7)'},{transform:'none'}],{duration:fall/FEEL.speed});await nap(fall);
    e.animate([{transform:'scale(1.07,.93)'},{transform:'none'}],{duration:110/FEEL.speed});ripple(L,e,c?(c.j?'#fbf1de':SUITC[c.s]):'#d9a7ff',1+i*.12+tier*.1);shake(.7+i*.12+tier*.1);const[x,,q]=mid(e);
    if(!c){SND.thud(0,.7);return}SND.thud(i);burst(x,q.bottom,{n:6+tier*2,colors:['#a29cb0',c.j?'#fbf1de':SUITC[c.s]],speed:1.8,up:.9,life:20,spread:q.width*.8});float(x,q.top+U,`+${h.pts[i]}`);add(h.pts[i],1+i*.12)};
  let when=0;await Promise.all(all.map((c,i)=>{const w=when;when+=Math.max(150,270-i*30);return slamDown(i,w)}));await nap(160);
  // 4. Tarots, one at a time, on the cards they change
  for(const f of h.fx||[]){const k=h.tarots.indexOf(f.t),e=el[h.cards.length+k],[x,y,r]=mid(e);await nap(110);SND.magic();kick(e,1.28,300);ring(x,y,'#d9a7ff',34);burst(x,y,{n:20,colors:['#d9a7ff','#fbf1de'],speed:2.6,up:1});await nap(190);f.add.forEach((a,i)=>{if(a){const[X,,q]=mid(el[i]);kick(el[i],1.14);float(X,q.top+U,`+${a}`,'fx')}});add(f.add.reduce((a,b)=>a+b,0),1.5);SND.pop(h.cards.length+1);await nap(300)}
  // 5. the bonus slams in
  const[tx,ty]=mid(tot);if(h.bonus){await nap(120+tier*45);const b=document.createElement('div');b.className='sbonus';b.textContent=`+${h.bonus}`;b.style.cssText=`color:${heat};top:${tot.style.top}`;L.append(b);const drop=170/FEEL.speed;b.animate([{transform:'translate(-50%,-260%) scale(3)',opacity:0},{transform:'translate(-50%,0) scale(1)',opacity:1}],{duration:drop,easing:'cubic-bezier(.6,0,1,.6)'});await nap(170);b.remove();SND.slam(tier);shake(1.4+tier*.9);ring(tx,ty,heat,50+tier*22,2+tier*.4);burst(tx,ty,{n:26+tier*18,colors:[heat,'#fbf1de','#f2b632'],speed:3+tier*.5,up:1.6,mark:tier>2?'any':null,life:36+tier*5,size:3});add(h.bonus,2.4);float(mid(tot)[2].right+U*(d?4:3),ty+U,`+${h.bonus}`,'',1.4)}
  // 6. the finish grows with the hand
  tot.style.color=heat;if(tier>3)tot.classList.add('hot'),name.classList.add('hot');if(tier>1){if(rays)rays.classList.add('on');SND.win(tier)}else tier?SND.coin():SND.land(.7);
  if(tier>3){if(fxLevel()>1&&!FEEL.skip){const f=document.createElement('div');f.className='flash';L.append(f)}rain(tier>4?2300:1400,['#f2b632','#ff4f9a','#7fd6c2','#fbf1de'])}if(tier>4)for(const k of[.2,.8])burst(innerWidth*k,ty,{n:60,colors:['#f2b632','#ff4f9a','#7fd6c2'],speed:5,up:3,mark:'any',life:70});
  await nap([260,380,820,1150,1900,2900][tier]);
  // 7. it settles into its place on the table
  const T_=target?.();if(T_){SND.whoosh();el.forEach((e,i)=>{const r=e.getBoundingClientRect(),q=T_.cards[i]?.getBoundingClientRect();if(q)e.animate([{transform:'none'},{transform:`translate(${q.left+q.width/2-r.left-r.width/2}px,${q.top+q.height/2-r.top-r.height/2}px) scale(${q.width/r.width})`}],{duration:200/FEEL.speed,easing:'ease-in',fill:'forwards'})});const s=T_.score.getBoundingClientRect(),[a,b]=mid(tot);tot.animate([{translate:'0 0',scale:1},{translate:`${s.left+s.width/2-a}px ${s.top+s.height/2-b}px`,scale:.45}],{duration:230/FEEL.speed,easing:'ease-in',fill:'forwards'});name.style.opacity=0;if(rays)rays.remove();await nap(230);SND.land(.5)}
  L.remove();$('#cols')?.classList.remove('hush');FEEL.on=FEEL.skip=false}
// rectangles spreading out from under a card
function ripple(L,e,c,big=1){if(!fxLevel())return;for(let k=0;k<2;k++){const r=document.createElement('div');r.className='rip';r.style.cssText=`left:${e.style.left};top:${e.style.top};width:${e.offsetWidth}px;height:${e.offsetHeight}px;color:${c}`;const b=document.createElement('i');r.append(b);L.prepend(r);b.animate([{inset:'0px',opacity:k?.55:1},{inset:`${-(2.6-k*.9)*big*U}px`,opacity:0}],{duration:(330+k*120)/FEEL.speed,delay:k*50,easing:'steps(9)',fill:'both'}).onfinish=()=>r.remove()}}
// a quiet, quick version for the other players, in place on their column
async function quick(hand,h){const tier=TIER[h.type],c=[...hand.querySelectorAll('.r>*')],t=$('.t',hand);if(!fxLevel()){SND.land(.4);return nap(250)}
  c.forEach(e=>e.style.opacity=0);t.style.opacity=0;for(let i=0;i<c.length;i++){c[i].style.opacity=1;c[i].animate([{translate:`0 ${-3*U}px`,scale:1.2},{translate:'0 0',scale:1}],{duration:120/FEEL.speed,easing:'ease-in'});SND.thud(i,.28);await nap(75)}
  await nap(70);t.style.opacity=1;kick(t,1.35,220);SND.pop(tier*2,.45);const[x,y]=mid(t);if(tier>1){burst(x,y-U*4,{n:10+tier*8,colors:[HEAT[tier],'#fbf1de'],speed:2.4});SND.slam(0)}if(tier>3){shake(2);SND.win(2)}await nap(160)}
// a player's score rolls up
async function roll(p,i){const a=p.shown??0,b=total(p),e=$(`.seat[data-p="${i}"] .s`),n=Math.min(12,Math.abs(b-a));if(!e){p.shown=b;return}for(let k=1;k<=n;k++){p.shown=Math.round(a+(b-a)*k/n);e.textContent=p.shown;if(p.me||k%2)SND.tick(k);await nap(24)}p.shown=b;e.textContent=b;kick(e,1.35,220)}
