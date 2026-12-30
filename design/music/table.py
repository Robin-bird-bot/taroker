# music for the first screen and for the tables. Pieces that sound together (stems) have the same length and start together, so the game can fade them in and out at any time
import sys,os; sys.dont_write_bytecode=True
from menu import *
def new(L,wet): m=Mix(L+8,wet=wet); m.d=np.zeros((2,int((L+9)*SR))); m.w=np.zeros_like(m.d); return m
def swell(x,a=.5,b=1,c=.5): n=x.shape[1]; return x*np.interp(np.arange(n),[0,n*.45,n],[a,b,c])
def tick(f=1900,l=.09): t=T(l); return np.sin(TAU*f*t)*np.exp(-t/.012)+filt(rng.standard_normal(len(t)),(1500,5200),'band')*np.exp(-t/.009)*.6
# ---------------- the first screen: 48 seconds, six chords. One soft piece, and beside it the sounds of either game
FB=8.; FL=48.; FC=[(38,[57,62,65]),(34,[58,62,65]),(43,[55,58,62]),(41,[57,60,65]),(39,[55,58,63]),(33,[57,61,64])]
def first_base():
    m=new(FL,.6)
    for i,(b,v) in enumerate(FC):
        t=i*FB; m.add(swell(strings(M(b),FB+1.6,1.8,2.,420,0,6),.7),t-.3,.075,wet=.6); m.add(organ(M(b+12),FB+1.4,1.5,1.9,0),t,.035,wet=.7)
        for k,n in enumerate(v): m.add(swell(choir(M(n),FB+1.6,2.2,2.4,'o',5),.5),t-.4,.04,p=(k-1)*.4,wet=1.1); m.add(organ(M(n),FB+1.4,1.6,1.9,0),t,.03,p=(1-k)*.3,wet=.8)
        for k,(at,n) in enumerate(((0,v[0]),(1.5,v[2]),(3,v[1]+12),(4,v[0]+12),(5.5,v[2]),(6.5,v[1]))): m.add(harp(M(n+(0 if n>60 else 12)),3.2,.9),t+at,.04 if k==0 else .03,p=-.35+k*.14,wet=1.1)
        for q in(0,4): m.add(taiko(54,1.6,.25),t+q,.055,wet=.6); m.add(taiko(50,1.4,.2),t+q+.38,.032,wet=.6)
    ring(m,'first-base',FL,t60=4.2,bright=.4,drive=.8,low=30,rate=80)
def first_t():
    m=new(FL,.8)
    for i,(b,v) in enumerate(FC):
        t=i*FB
        for k,n in enumerate(v): m.add(organ(M(n+12),FB+1.2,.8,1.5,.1),t,.045,p=(k-1)*.35,wet=.8); m.add(swell(choir(M(n+(12 if n<61 else 0)),FB+1.4,1.8,2.2,'o',5),.6),t-.3,.045,p=(1-k)*.5,wet=1.3)
        m.add(organ(M(b),FB+1.2,.8,1.5,.2),t,.07,wet=.6)
    for t,l,n in((2,3,77),(5,2.6,74),(8.5,3.4,74),(12,3,77),(16.5,3,79),(20,3.4,77),(24.5,3,81),(28,3.4,77),(32.5,3,79),(36,3.4,75),(40.5,3.4,76),(44,3.6,73)): m.add(choir(M(n),l+.9,.7,1.2,'a',4),t-.15,.05,p=.15,wet=1.5)
    for t,n in((1,86),(4,89),(6.5,93),(10,89),(14,94),(17.5,91),(22,86),(27,93),(30,89),(34.5,87),(38,91),(42,88),(46,85)): m.add(bell(M(n),4,1.2,.25),t,.024,p=float(rng.uniform(-.7,.7)),wet=1.6)
    ring(m,'first-taroker',FL,t60=4.6,bright=.45,drive=.75,low=60,rate=80)
def first_w():
    m=new(FL,.4)
    for b in range(24):
        t=b*2.; m.add(drums(1.9,50),t,.36,wet=.5); m.add(taiko(76,1.1,.6),t+1,.13,-.4,wet=.4); m.add(taiko(84,1.1,.6),t+1.5,.1,.4,wet=.4)
        if b%4==3:
            for k in range(6): m.add(taiko(92-k*3,.9,.6),t+1+k/6,.05+.02*k,-.5+k*.2,wet=.4)
    for i,(b,v) in enumerate(FC):
        t=i*FB; m.add(swell(choir(M(b if b>36 else b+12),FB+1.2,1.4,1.8,'o',7),.6),t-.2,.07,wet=.8)
        for q,l,d in((0,1.1,0),(2,.5,0),(3,1.1,0),(4,1.1,0),(6,.5,0),(7,.9,-1 if i in(4,5) else 0)): n=(b if b>36 else b+12)+d; m.add(hoh(M(n),l,to='a' if l>1 else None),t+q,.085,wet=.6); m.add(hoh(M(n+7),l),t+q,.035,wet=.7)
    ring(m,'first-warot',FL,t60=2.8,bright=.45,drive=.85,low=28,rate=80)
# ---------------- Taroker's table: 64 seconds, ten chords of two bars. Softer than the menu and always moving a little
TQ=.8; TB=8*TQ; TL=10*TB; TC=[(38,[57,62,65]),(34,[58,62,65]),(43,[55,58,62]),(45,[57,61,64]),(38,[57,62,65]),(41,[57,60,65]),(36,[55,60,64]),(43,[58,62,67]),(34,[53,58,62]),(33,[57,61,64])]
def table_base():
    m=new(TL,.5)
    for i,(b,v) in enumerate(TC):
        t=i*TB; m.add(organ(M(b),TB+1.,1.,1.5,.05),t,.085,wet=.5); m.add(organ(M(b+12),TB+1.,1.,1.5,0),t,.035,wet=.5)
        for k,n in enumerate(v):
            m.add(organ(M(n),TB+.9,1.2,1.5,0),t,.028,p=(k-1)*.3,wet=.8)
            if i%2 or i>5: m.add(swell(choir(M(n),TB+1.3,2.,2.2,'o',5),.45),t-.3,.036,p=(1-k)*.4,wet=1.1)
        A_=[v[0],v[1],v[2],v[1]+12,v[0]+12,v[2],v[1],v[2]+0]
        for k in range(16):
            n=A_[(k*3+i)%8] if k%4 else v[0]-0; m.add(harp(M(n+(12 if n<60 else 0)),1.7,.42),t+k*TQ/2+float(rng.uniform(-.008,.008)),(.04 if k%8==0 else .025 if k%2==0 else .018),p=-.45+(k%8)*.13,wet=.8)
        for q in(0,4): m.add(taiko(52,1.5,.3),t+q*TQ,.075,wet=.5)
        m.add(taiko(60,1.2,.25),t+3.5*TQ,.034,wet=.5); m.add(taiko(60,1.2,.25),t+7.5*TQ,.034,wet=.5)
        for k in range(8): m.add(tick(1700 if k%2 else 1350),t+(k+.5)*TQ,.011,p=.5 if k%2 else -.5,wet=.5)
    for t,l,n in((14.4,3.2,74),(17.6,2.4,70),(20,3.6,69),(33.6,3,72),(36.8,2.6,77),(40,3.6,76),(46.4,3,74),(49.6,2.4,70),(58.4,3.4,73)): m.add(choir(M(n),l+.8,.7,1.2,'o',4),t,.034,p=.15,wet=1.5)
    for t,n in((3.2,86),(11.2,89),(16,91),(24,85),(27.2,88),(35.2,93),(43.2,84),(52.8,86),(60,88)): m.add(bell(M(n),3.6,1.,.25),t,.018,p=float(rng.uniform(-.7,.7)),wet=1.6)
    ring(m,'table-taroker',TL,t60=3.8,bright=.42,drive=.75,low=30,rate=88)
def table_rising():      # a constellation that is rising: strings wake up, the pulse gets firmer
    m=new(TL,.45)
    for i,(b,v) in enumerate(TC):
        t=i*TB
        for k,n in enumerate(v): m.add(swell(strings(M(n+(12 if n<59 else 0)),TB+.7,.9,.8,1900,6.5,6),.55,1,.8),t,.05,p=(k-1)*.5,wet=.6)
        for k in range(16): m.add(strings(M(b+12 if b<40 else b),.34,.02,.12,1100,0,5),t+k*TQ/2,.052 if k%4==0 else .034,p=-.25 if k%2 else .25,wet=.35)
        for k in range(8): m.add(harp(M(v[k%3]+(24 if v[k%3]<62 else 12)),1.4,.35),t+k*TQ+TQ*.25,.024,p=.5-(k%4)*.33,wet=.9)
        m.add(drums(1.6,54,.7),t,.17,wet=.45); m.add(taiko(66,1.2,.6),t+3*TQ,.09,-.35,wet=.4); m.add(drums(1.6,54,.6),t+4*TQ,.12,wet=.45); m.add(taiko(72,1.2,.6),t+6.5*TQ,.08,.35,wet=.4); m.add(taiko(78,1.,.6),t+7*TQ,.09,-.2,wet=.4)
    for t,l,n in((0,3.2,69),(3.2,3.2,74),(6.4,4.6,74),(12.8,3.2,74),(16,3,79),(19.2,5,76),(25.6,3.2,77),(28.8,3.2,81),(32,5,81),(38.4,3,79),(41.6,3,76),(44.8,5.4,74),(51.2,3.2,77),(54.4,3,74),(57.6,5.6,73)): m.add(strings(M(n),l+.5,.5,.6,2600,0,6),t,.05,p=.1,wet=.8)
    ring(m,'table-rising',TL,t60=3.2,bright=.5,drive=.8,low=34,rate=80)
def table_ascended():      # ascended: the whole choir, the great organ and the drums
    m=new(TL,.5)
    for i,(b,v) in enumerate(TC):
        t=i*TB; m.add(organ(M(b),TB+.8,.15,1.,1.),t,.14,wet=.5); m.add(organ(M(b-12 if b>40 else b),TB+.8,.15,1.,.5),t,.08,wet=.4)
        for k,n in enumerate(v): m.add(organ(M(n+12),TB+.7,.12,.9,.9),t,.055,p=(k-1)*.4,wet=.7); m.add(swell(choir(M(n+(12 if n<59 else 0)),TB+.9,.5,1.1,'a',8),.75,1,.8),t-.08,.085,p=(1-k)*.6,wet=.9); m.add(choir(M(n-12 if n>59 else n),TB+.9,.5,1.1,'o',7),t-.08,.05,p=(k-1)*.6,wet=.8)
        for q,v_ in((0,.3),(1.5,.12),(2,.2),(3.5,.13),(4,.27),(5.5,.12),(6,.2),(7,.14),(7.5,.17)): m.add(drums(1.7,52,.9),t+q*TQ,v_,wet=.45)
        if i%5==0: m.add(crash(3.4,1.),t,.07,wet=.6)
        if i%5==4: m.add(rcym(TB/2),t+TB/2,.05,wet=.5)
    for t,l,n in((0,3.2,81),(3.2,3.2,77),(6.4,4.8,82),(12.8,3.2,79),(16,3.2,82),(19.2,5,81),(25.6,3.2,81),(28.8,3.2,86),(32,5,84),(38.4,3.2,84),(41.6,3.2,79),(44.8,5,82),(51.2,3.2,82),(54.4,3.2,77),(57.6,5.8,81)): m.add(choir(M(n),l+.5,.3,.8,'a',7),t,.075,p=.1,wet=1.1)
    ring(m,'table-ascended',TL,t60=3.8,bright=.55,drive=.95,low=28,rate=88)
def table_cosmic():      # Planets and Anomalies: something very large is close by
    m=new(TL,.45)
    for i,(b,v) in enumerate(TC):
        t=i*TB; m.add(braam(M(b if b<40 else b-12),3.6,.9,1.2,1700),t,.2,wet=.5)
        if i%2: m.add(braam(M(39),1.8,.7,.8,1500),t+TB*.72,.13,wet=.5)
        o=[b+12,b+12,b+13,b+12,b+19,b+12,b+13,b+15]
        for k in range(32): n=o[k%8]; m.add(strings(M(n if n<56 else n-12),.21,.012,.07,1500,0,5),t+k*TQ/4,.055 if k%4==0 else .032,p=-.4 if k%2 else .4,wet=.3)
        for q,v_ in((0,.36),(.75,.14),(1.5,.2),(2.5,.14),(3,.2),(4,.33),(4.75,.14),(5.5,.2),(6.5,.16),(7,.2),(7.25,.12),(7.5,.17),(7.75,.2)): m.add(drums(1.6,50,1.),t+q*TQ,v_,wet=.4)
        for n in(v[2]+12,v[2]+13 if i%2 else v[2]+18): m.add(swell(choir(M(n if n<82 else n-12),TB+.6,1.6,1.4,'a',7),.35,1,.9),t,.05,p=float(rng.uniform(-.6,.6)),wet=1.2)
        m.add(sub(66,29,2.6,.9),t,.16,wet=.2)
        if i%5==4: m.add(riser(TB*.9,140,1000),t+TB*.1,.09,wet=.5)
        if i%5==0: m.add(crash(3.6,1.2),t,.08,wet=.6)
    ring(m,'table-cosmic',TL,t60=3.4,bright=.5,drive=1.,low=26,rate=88)
# ---------------- Warot's table: the drums from the menu, further away and more watchful. The men only call now and then
def table_warot():
    bpm=84; q=60/bpm; bar=4*q; L=16*bar; m=new(L,.42)
    for b in range(16):
        t=b*bar; m.add(drums(2.,49,.8),t,.36,wet=.5); m.add(drums(1.7,52,.6),t+2.5*q,.2 if b%2 else .14,wet=.5)
        for at,v,p,f in((1,.1,-.4,80),(1.75,.06,.4,88),(3,.13,-.2,76),(3.5,.08,.35,84)): 
            if not(b%8==7 and at>1.5): m.add(taiko(f*(1+rng.normal()*.01),1.1,.6),t+at*q+float(rng.uniform(-.006,.006)),v,p,wet=.4)
        for k in range(8): m.add(filt(taiko(230,.22,1.5),(600,5000),'band'),t+k*q/2+float(rng.uniform(-.004,.004)),.02 if k%2 else .012,.6 if k%2 else -.6,wet=.5)
        if b%8==7:
            for k in range(10): m.add(taiko(98-k*2.5,.9,.7),t+1.5*q+k*q/4,.05+.016*k,-.6+k*.13,wet=.4)
    for i,n in enumerate((38,38,39,38,36,38,39,38)): m.add(swell(strings(M(n),2*bar+1,1.6,1.8,520,0,6),.6),i*2*bar-.2,.075,wet=.5); m.add(swell(choir(M(n),2*bar+1,1.8,1.8,'o',7),.5),i*2*bar-.2,.04,wet=.9)
    for b in(3,7,11,14,15):
        for at,l,d in((0,.62,0),(1,.3,1),(1.5,1.1,0)): m.add(hoh(M(38+d),l*q+.1,to='a' if l>1 else None),b*bar+at*q,.075,wet=.7); m.add(hoh(M(45+d),l*q+.1),b*bar+at*q,.035,wet=.8)
    for b,n in((1,62),(5,63),(9,65),(13,63)): m.add(swell(strings(M(n),bar*1.6,1.,1.4,1300,5,5),.3),b*bar,.035,p=.3,wet=1.)
    ring(m,'table-warot',L,t60=2.9,bright=.45,drive=.85,low=28,rate=88)
if __name__=='__main__': globals()[sys.argv[1]]()
