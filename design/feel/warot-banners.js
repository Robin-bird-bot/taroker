// ================= BANNERS =================
// War items that hang at the table on the side of whoever played them, for three rounds. They help that side only
// p.ban: [{k: which one, left: how many rounds, this one included}]
const BANR=3,BANMAX=3;
Object.assign(WARS,{
  bswords:{n:'Swords Banner',bn:1,t:'For 3 rounds, your Swords have +2 strength.',min:50,v:70,w:.9,want:p=>.35+p.h.filter(c=>c.s==='swords').length*.15},
  bcups:{n:'Cups Banner',bn:1,t:'For 3 rounds, your Cups have +2 strength.',min:50,v:70,w:.9,want:p=>.35+p.h.filter(c=>c.s==='cups').length*.15},
  bwands:{n:'Wands Banner',bn:1,t:'For 3 rounds, your Wands have +2 strength.',min:50,v:70,w:.9,want:p=>.35+p.h.filter(c=>c.s==='wands').length*.15},
  bpentagrams:{n:'Pentagrams Banner',bn:1,t:'For 3 rounds, your Pentagrams have +2 strength.',min:50,v:70,w:.9,want:p=>.35+p.h.filter(c=>c.s==='pentagrams').length*.15},
  bnumbers:{n:'Numbers Banner',bn:1,t:`For 3 rounds, your cards from 2 to 10 have +1 strength.`,min:75,v:105,w:.8,want:()=>.8},
  bmiddle:{n:'Middle Lane Banner',bn:1,t:'For 3 rounds, your card in the middle lane has +2 strength.',min:50,v:85,w:.9,want:()=>.7},
  binspiring:{n:'Inspiring Banner',bn:1,t:'For 3 rounds, your first attack of the round has +5 attack.',min:50,v:80,w:.9,want:()=>.7},
  bavenging:{n:'Avenging Banner',bn:1,t:'For 3 rounds, each time a card of yours dies, your others in play get +1 strength.',min:50,v:85,w:.9,want:()=>.7}});
const BANIMG={};for(const k in BANART){BANIMG[k]=new Image;BANIMG[k].src=BANART[k]}
for(const k of Object.keys(WARS).filter(k=>WARS[k].bn))
  // a war banner: the pole stands still, and the cloth moves in the wind, more at its foot than at the crossbar
  LIVE['ban-'+k]=(id,_,now)=>{const f=liveOf(id,72,116),x=f.x,m=BANIMG[k],p=BANIMG[k==='bavenging'?'pole-dark':'pole'],t=now/1000,z=k.length*1.7;x.clearRect(0,0,72,116);if(!m.complete||!p.complete)return f.cv;for(let y=19;y<98;y++){const q=(y-19)/79,d=Math.round((Math.sin(t*1.7-q*3.6+z)*2.7+Math.sin(t*3-q*6.4+z)*1.1)*q**.8);x.drawImage(m,0,y,64,1,4+d,y,64,1)}
    x.globalCompositeOperation='source-atop';for(let y=21;y<98;y++){const q=(y-19)/79,l=Math.sin(t*1.7-q*5.6+z+.9);if(l>.3||l<-.4){x.fillStyle=l>0?'rgba(255,240,210,.15)':'rgba(8,2,10,.26)';x.fillRect(0,y,72,1)}}
    x.globalCompositeOperation='destination-over';x.drawImage(p,4,0);x.globalCompositeOperation='source-over';x.drawImage(p,0,0,64,20,4,0,64,20);return f.cv};
const hasBan=(s,k)=>!!Q.s[s].ban?.some(b=>b.k===k),bansOf=s=>Q.s[s].ban??=[];
// what the banners of a side do to one of its cards (called by stats)
function banStats(s,c,i,by_){const B=Q.s[s].ban;if(!B?.length||c.j)return;if(hasBan(s,'b'+c.s))by_({w:'b'+c.s},2,2);if(hasBan(s,'bnumbers')&&isNumber(c))by_({w:'bnumbers'},1,1);if(i==null||i==='j')return;if(hasBan(s,'bmiddle')&&i===1)by_({w:'bmiddle'},2,2);if(hasBan(s,'binspiring')&&!Q.s[s].struck)by_({w:'binspiring'},5,0)}
// a card of s died: the others in play take heart
function avenge(s,c){if(!hasBan(s,'bavenging')||Q.over)return;const l=own_l(s).filter(i=>Q.s[s].l[i]!==c&&!Q.s[s].l[i].j);if(!l.length)return;l.forEach(i=>(Q.s[s].l[i].tb??=[]).push({w:'bavenging',a:1,d:1,left:99}));banPulse(s,'bavenging');l.forEach(i=>later1(()=>fxBurst(lane(s,i),['#ea5a50','#8a2038','#ffd0c0'],18,{up:1.6}),160))}
// ---- where they stand: planted on both sides of their owner. The rival's rise next to the character and the cards in front of it, yours next to your cards and your hand. The first one to the left, the second to the right, the third behind the first. Upright, in the open ground between the two rows
const banTab=(s,k)=>$(`.wbn[data-s="${s}"][data-k="${k}"]`),banPulse=(s,k)=>{const e=banTab(s,k);if(!e||!fxLevel())return;const[x,y,r]=mid(e);kick(e,1.15,300);burst(x,y,{n:18,colors:['#ffe7a0','#fff'],speed:2,up:.8,life:30,spread:r.width})};
function banTabs(){$$('.wbn').forEach(e=>e.remove());if(!Q?.s||G!=='warot'||document.body.classList.contains('bare'))return;const f=$('.felt');if(!f)return;const z=stage.getBoundingClientRect(),r=f.getBoundingClientRect(),P=MODE==='port',d=MODE==='desk',X=(r.left-z.left)/U,W=r.width/U,n=Math.max(...Q.s.map(p=>p.l.length)),l0=LX(0)-X,r0=X+W-(LX(n-1)+LW),rows=LW*1.4;
  const A=116/72,T=(r.top-z.top)/U,Hf=r.height/U;
  [1,0].forEach(s=>bansOf(s).forEach((b,i)=>{let w,x,y,rot=0;
    if(P){w=7.2;const mid_=(LY[0]+LY[1]+rows)/2;x=X+W-(i+1)*(w-.5)-.8;y=s?LY[1]+rows+.9:LY[0]-w*A-.6}
    else if(Math.min(l0,r0)-(!d&&(Q.s[s].plans||[]).some(k=>!WARS[k].bf)?6.6:0)<(d?11:8)){
      // no open ground beside four or five lanes: the rival's stand at the shoulders of the character, yours at the ends of your hand
      const cx=M.w/2,fw=(d?16.76:9.95)*102/88;w=d?10.4:6;x=s?[cx-fw/2-w-.4,cx+fw/2+(d?13.5:10.5),cx-fw/2-w*1.85][i]:[d?27:19.6,d?105:79.6,d?21.5:14.6][i];y=s?Math.max(.3,T+(d?1.6:.8)-w*A):HH-w*A+(d?-.6:.6);rot=[-2,2,-4][i]}
    else{const left=i!==1,room=left?l0:r0,tabs=!d&&left&&(Q.s[s].plans||[]).some(k=>!WARS[k].bf)?6.6:0,two=left&&bansOf(s).length>2,back=i===2;w=Math.max(d?9:6.4,Math.min(d?17:11.6,(room-tabs-1)/(two?1.42:1)));const free=room-tabs;x=left?X+tabs+Math.max(-.5,(free-w*(two?1.42:1))/2)+(back?0:two?w*.42:0):X+W-room+Math.max(0,(free-w)/2);const foot=s?T+Hf/2-(d?9.5:3.4):T+Hf+(d?4.2:1.2);y=Math.max(.4,foot-w*A-(back?w*.16:0));rot=back?-5:left?two?3:-2:2}
    const e=document.createElement('button');e.className='wbn';e.dataset.s=s;e.dataset.k=b.k;e.style.cssText=at(x,y,w,w*A)+(rot?`transform:rotate(${rot}deg);`:'')+(i===2?'z-index:5;':'');e.setAttribute('aria-label',`${s?poss(ASH):'Your'} ${WARS[b.k].n}, ${b.left} ${b.left>1?'rounds':'round'} left`);e.innerHTML=`<canvas class="lv" data-s="ban-${b.k}" width="72" height="116"></canvas><span class="wbd">${'<i></i>'.repeat(b.left)}</span>`;e.onclick=()=>panel(`<h3>${WARS[b.k].n}</h3><p>${WARS[b.k].t}</p><p>${b.left>1?`${b.left} rounds left`:'Last round'}</p>`,'bfp');stage.append(e)}));films()}
// it is put up: the cloth unrolls
async function raiseBanner(s,k){const l=bansOf(s),b=l.find(b=>b.k===k);if(b)b.left=BANR;else{if(l.length>=BANMAX)l.splice(l.indexOf([...l].sort((a,b)=>a.left-b.left)[0]),1);l.push({k,left:BANR})}banTabs();refresh();const e=banTab(s,k);SND.riffle?.(0,5);SND.brass(130,.4,.3);if(!e||!fxLevel())return nap(200);const c=$('canvas',e),[x,y,r]=mid(e);c.style.transformOrigin='50% 100%';c.animate([{transform:'translateY(-60%) rotate(-9deg)',opacity:0},{transform:'translateY(3%) scaleY(.93)',opacity:1,offset:.42},{transform:'rotate(4deg)',offset:.62},{transform:'rotate(-2deg)',offset:.8},{transform:'none'}],{duration:620/FEEL.speed,easing:'steps(18)'});await nap(260);SND.slam(.7);SND.thud(4);shake(3);burst(x,y+r.height*.48,{n:26,colors:['#ffe7a0','#8d7a6a','#fff'],speed:2.6,up:.8,life:30,spread:r.width});await nap(260)}
// a new round: every banner has one less to go, and one that is done falls off its pole
function banRound(){[0,1].forEach(s=>{const l=bansOf(s);l.forEach(b=>b.left--);const gone=l.filter(b=>b.left<=0);Q.s[s].ban=l.filter(b=>b.left>0);Q.s[s].struck=0;gone.forEach(b=>{note(`${s?poss(ASH):'Your'} ${WARS[b.k].n} came down`);const e=banTab(s,b.k);if(!e||!fxLevel())return;const r=e.getBoundingClientRect(),f=document.createElement('canvas');f.width=72;f.height=116;f.getContext('2d').drawImage($('canvas',e),0,0);f.style.cssText=`position:fixed;z-index:40;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;image-rendering:pixelated;pointer-events:none;transform-origin:50% 100%`;document.body.append(f);SND.thud?.(3);f.animate([{transform:'none',opacity:1},{transform:'rotate(12deg)',offset:.3},{transform:`translateY(${r.height*.25}px) rotate(74deg)`,opacity:1,offset:.85},{transform:`translateY(${r.height*.3}px) rotate(80deg)`,opacity:0}],{duration:760/FEEL.speed,easing:'ease-in'}).onfinish=()=>f.remove()})})}
// elsewhere in a tournament the banners of the others go on counting too
const banAway=p=>{if(p.ban)p.ban=p.ban.filter(b=>--b.left>0)};
