// ================= THE LITTLE QUESTION MARKS =================
// beside a setting that needs a word about it. Point at one (or tap it, or reach it with the Tab key) and a small window says what the setting does and what each choice means
// name of the setting on screen: [what it is, [choice, what it does], ...]
const HELP={
'Private sounds':['For playing next to each other. Decides if your sounds can give away your secrets.',['Off','Sounds may differ, like a higher note for a better gem.'],['On','Anything only you should know, like gems and hidden perks, sounds the same or stays silent.']],
'Effects':['How much moves on the screen.',['Full','Every particle, flash and shake.'],['Calm','Fewer particles and softer flashes.'],['Off','No moving effects.']],
'Your cards':['How your hand lies on the screen.',['Fan','Curved, like in a real hand.'],['Row','Straight, side by side.']],
'Played hands':['How solid played hands look. Lower lets more of the sky show through.'],
'Sky':['How bright the constellation behind the table is.'],
'Planets':['How planets look in the sky.',['Turning','They slowly spin.'],['Still','They look like the drawings on the cards.']],
'Bot reactions':['How computer players react to what happens.',['Off','They keep quiet.'],['Pictures','A small picture beside them.'],['Both','A picture and a few words.']],
'Difficulty':['How well a computer player thinks. It never gets extra cards and never sees yours.',['Easy','Forgets cards, thinks one turn ahead and sticks to one plan.'],['Normal','Remembers most things and expects your answer.'],['Hard','Remembers everything, plans the whole round and bluffs.'],['Random','Nobody knows until the game ends.']],
'Archetype':['How it likes to play.',['Tactical','Does whatever is best right now.'],['Offensive','Hits hard and builds cards nothing can stop.'],['Defensive','Protects its cards and lets you run into them.'],['Random','You have to work it out. It is shown when the game ends.']],
'Win rate':['How many of the rounds you used it in were won.',['The line','Your average over all rounds.'],['Faded','Used fewer than 10 times, so it says little yet.'],['Best win rate','The more rounds behind a rate, the more it counts for the order.']],
'Lanes':['Where you put your cards.',['How often','Where each card goes. A row adds up to 100%.'],['Win rate','Rounds won with that card in that lane. Orange is above your average, blue below.']],
'Archetype ':['How it likes to play.',['Tactical','Does whatever is best right now.'],['Gambler','Goes for big hands, whatever the odds.'],['Steady','Takes the points it is sure of.'],['Hostile','Spends its Tarots on ruining your hands.'],['Builder','Cares about its own hands and little else.'],['Random','You have to work it out. It is shown when the game ends.']],
// ---- Taroker
'Last round':['The game ends after this round, and whoever has the most victories wins.',['Off','The game goes on until someone has enough victories.']],
'Turn timer':['How long a turn may take. When it runs out, the cards you picked are played, or your best single card.'],
'Burdens':['Bad effects that can come with your Tarots.',['Off','No burdens.'],['Rare, Normal, Common','How many burdened Tarots are in the deck.']],
'Points':['Each point adds or removes one copy of a Tarot in everyone\u2019s deck.'],
'Rituals to pick from':['How many Rituals you hold after winning a round.'],
'After a lost round':['How many Rituals you hold after losing a round.'],
'Altar places':['When the three places for Rituals open.',['One by one','One more each round.'],['All open','All of them from the first round.']],
'Places that stay locked':['Altar places that never open in this game.'],
'mode':['How the chances change during a game.',['Set','The same every round.'],['Increasing','Rarer kinds get likelier each round.'],['Ascending','Any constellation may turn into a rarer kind.'],['Mixed','Both together.']],
'level':['How often rare constellations come.',['Calm','Almost never.'],['Normal','Now and then.'],['Wild','Often.'],['Chaos','Almost every round.']],
// ---- Warot
'Cards per player':['Each deck is this many random cards from a full deck of your own.'],
'Mana limit':['The most mana you can hold at once, all colors together.'],
'Winner picks from':['After winning a round you keep one perk or Tarot out of this many.'],
'Loser picks from':['After losing a round you keep one perk or Tarot out of this many.'],
'Time to place cards':['When it runs out, random cards are placed for you. The bar shows for the last 10 seconds.'],
'Tarots at once':['How many Tarots you can have active. A new one after that replaces an old one.'],
'Empty slots per spell':['Each spell you own also adds this many empty slots. More empty slots mean fewer spells each round.'],
'Spells each round':['How many slots you draw each round. A slot holds a spell or is empty.'],
'Place':['Where the auction is held. Only the look changes.'],
'How often':['How many rounds pass between auctions.',['Everyone once','After everyone has played everyone else once.']],
'Lots with two players':['How many things are for sale. Each extra player adds one more.'],
'Minimum bids':['Each lot needs a total bid of at least this much.',['Off','Any bid can win.'],['On','A lot below its minimum is not sold.']],
'Bids per turn':['How many gems you can bid before the next player\u2019s turn.'],
'False bids':['Bids worth 0 that look real to everyone else. You get this many each auction.'],
'Spoils':['Cards you get for losing a round. They are played during the auction.'],
'Spoils for a loss':['How many Spoils a lost round gives.',['Auto','Two with up to three players, one with more.']],
'War items':['Plans, banners and battlefields. They are used once, before cards are placed.'],
'War items at the start':['How many random War items everyone begins with.'],
'War items each round':['How many War items you can play in one round.']};
const qm=k=>HELP[k]?`<i class="qm" tabindex="0" role="button" data-h="${k}" aria-label="What does ${k==='mode'||k==='level'?'this':k} do?">?</i>`:'';
{let at=null,tip=null;const off=()=>{tip?.remove();at?.removeAttribute('aria-describedby');tip=at=null},
  on=q=>{if(at===q)return;off();const[t,...l]=HELP[q.dataset.h]||[];if(!t)return;at=q;tip=document.createElement('div');tip.id='qtip';tip.className='box';tip.setAttribute('role','tooltip');tip.innerHTML=`<p>${t}</p>${l.map(([a,b])=>`<p><b>${a}</b>${b}</p>`).join('')}`;tip.style.setProperty('--tc',getComputedStyle(q).getPropertyValue('--tc')||'#f2b632');document.body.append(tip);q.setAttribute('aria-describedby','qtip');
    const r=q.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight,g=8;let x=Math.max(g,Math.min(innerWidth-w-g,r.left+r.width/2-w*.2)),y=r.bottom+g;if(y+h>innerHeight-g)y=r.top-h-g;if(y<g){y=Math.max(g,Math.min(innerHeight-h-g,r.top+r.height/2-h/2));x=r.right+g+w<innerWidth?r.right+g:Math.max(g,r.left-g-w)}tip.style.left=x+'px';tip.style.top=y+'px';
    if(fxLevel())tip.animate([{opacity:0,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:110,easing:'steps(4)'})};
  const q_=v=>v.target.closest?.('.qm');
  addEventListener('pointerover',v=>{if(v.pointerType==='touch')return;const q=q_(v);q?on(q):at&&at!==document.activeElement&&off()});
  addEventListener('pointerdown',v=>{const q=q_(v);if(!q)return off();v.preventDefault();if(v.pointerType==='touch')at===q?off():(SND.pick(2),on(q))},true);
  addEventListener('click',v=>{if(q_(v)){v.preventDefault();v.stopPropagation()}},true);   // a slider would take the focus from its own question mark
  addEventListener('focusin',v=>{const q=q_(v);if(q)on(q);else off()});
  addEventListener('keydown',v=>{if(!at)return;if(v.key==='Escape'){v.stopPropagation();off()}},true);
  addEventListener('scroll',off,true);addEventListener('resize',off);
  setInterval(()=>{if(at&&!at.isConnected)off()},200)}
