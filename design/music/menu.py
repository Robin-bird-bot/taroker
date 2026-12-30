# the two menu pieces. Both go round without a seam: the tail of the last bar is laid over the first
import sys,os,subprocess; sys.dont_write_bytecode=True
from studio import *
import studio, wave
OUT_='./'
def ring(m,name,L,peak=.8,tail=7,pad=.25,rate=96,**k):
    m.l=L+tail; m.d=np.pad(m.d,((0,0),(0,max(0,int((m.l+.6)*SR)-m.d.shape[1])))); m.w=np.pad(m.w,((0,0),(0,m.d.shape[1]-m.w.shape[1])))
    x=master(m,name,fade=0,**k); n=int(round(L*SR)); y=x[:,:n].copy(); r=x[:,n:]; y[:,:r.shape[1]]+=r; y*=peak/np.abs(y).max()
    q=int(pad*SR); z=np.concatenate([y[:,-q:],y,y[:,:q]],1)      # a quarter second of the other end on each side, so the player can jump anywhere near it
    d=(np.clip(z.T,-1,1)*32767).astype('<i2'); w=wave.open(OUT_+name+'.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(d.tobytes()); w.close()
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',OUT_+name+'.wav','-b:a',f'{rate}k',OUT_+name+'.mp3']); print(name,round(L,3),os.path.getsize(OUT_+name+'.mp3'),'rms',round(float(np.sqrt((y**2).mean())),3))
M=lambda n:440*2**((n-69)/12)
# ---------------- Taroker: a quiet organ in an empty church, a choir far away, a few bells
def taroker():
    B=8.; L=8*B; m=Mix(L+8,wet=.62); m.d=np.zeros((2,int((L+9)*SR))); m.w=np.zeros_like(m.d)
    ch=[(38,[57,62,65],[]),(38,[58,62,65],[69]),(43,[58,62,67],[]),(45,[57,61,64],[]),(41,[57,60,65],[]),(36,[55,60,64],[]),(34,[58,62,65],[]),(33,[57,62,64],[57,61,64])]
    for i,(b,v,_) in enumerate(ch):
        t=i*B; two=i==7
        m.add(organ(M(b),B+1.2,.9,1.6,.12),t,.115,wet=.5); m.add(organ(M(b+12),B+1.,.9,1.6,.05),t,.06,wet=.5)
        for k,n in enumerate(v): m.add(organ(M(n),(B/2 if two and k==1 else B)+.9,.8,1.3,0),t,.05,p=(k-1)*.35,wet=.7)
        if two: m.add(organ(M(61),B/2+.9,.6,1.3,0),t+B/2,.05,wet=.7)
        if i>=1:      # the choir hums the chord, very softly, and swells in the middle
            for k,n in enumerate(v):
                
                if two and k==1: m.add(choir(M(62),B/2+.8,1.6,1.,'o',6),t-.2,.044,wet=1.1); m.add(choir(M(61),B/2+1.4,1.,2.2,'o',6),t+B/2-.1,.046,wet=1.1); continue      # the held note falls to the third
                x=choir(M(n if n<66 else n-12),B+1.4,2.4,2.4,'o',6); e=np.interp(T(B+1.4),[0,B*.45,B+1.4],[.5,1,.55]); m.add(x*e[:x.shape[1]],t-.3,.052,wet=1.1)
    # one high line, like a single voice from the gallery
    for t,l,n in((18,3.4,74),(21.2,1.4,72),(22.4,3.4,70),(25.6,5.4,69),(33,2.6,72),(35.4,1.4,74),(36.6,3.6,77),(40.4,3.4,76),(43.6,3.2,72),(48.4,2.8,74),(51,2,77),(52.8,3.6,74),(56.6,3.4,76),(59.8,4.6,73)): m.add(choir(M(n),l+.9,.7,1.2,'a',4),t-.15,.047,p=.12,wet=1.5)
    for t,n in((3,86),(4.5,81),(6,89),(12.5,89),(13.5,86),(29,85),(30.5,88),(31.5,81),(38.5,89),(46.5,88),(47.2,84),(54.5,86),(55.6,89),(62,85),(63,81)): m.add(bell(M(n),4,1.3,.25),t,.019,p=float(rng.uniform(-.7,.7)),wet=1.7)
    for i,(b,v,_) in enumerate(ch):
        if i%2==0:
            for k,n in enumerate([v[0],v[1],v[2],v[0]+12,v[1]+12,v[2]+12]): m.add(harp(M(n+12),2.4,.7),i*B+4+k*.5,.022,p=-.5+k*.2,wet=1.3)
    ring(m,'menu-taroker',L,t60=4.6,bright=.4,drive=.72,low=30)
# ---------------- Warot: low drums before a battle, and a row of men answering them
def hoh(n,l,v=1.,hi='o',to=None):
    l0=l; f=hz(n); o=np.zeros((2,int((l+.25)*SR)))
    for k in range(4):
        x=choir(f*2**(rng.normal()*.12/12),l+.1,.035,.16,hi,5,to); d=int(rng.uniform(0,.035)*SR); s=min(x.shape[1],o.shape[1]-d); o[:,d:d+s]+=pan(x.mean(0)[:s],(k-1.5)*.5)
    t=T(l+.25)[:o.shape[1]]; b=filt(rng.standard_normal(o.shape),(500,2200),'band')*np.exp(-t/.05)*np.minimum(1,t/.012)*float(np.abs(o).max())*.5; o=o[:,:b.shape[1]]+b
    return np.tanh(filt(o,2600,'low')*1.5)
def warot():
    bpm=80; q=60/bpm; bar=4*q; L=16*bar; m=Mix(L+8,wet=.36); m.d=np.zeros((2,int((L+9)*SR))); m.w=np.zeros_like(m.d)
    big=lambda t,v=.3: m.add(drums(2.,50),t,v,wet=.5); mid_=lambda t,v=.12,p=0,f=78: m.add(taiko(f*(1+rng.normal()*.01),1.1,.7),t,v,p,wet=.4); rim=lambda t,v=.03,p=.4: m.add(filt(taiko(210,.25,1.6),(500,5000),'band'),t,v,p,wet=.5)
    for b in range(16):
        t=b*bar; full=b>=4; end=b%4==3
        big(t,.4); big(t+2.5*q,.26 if full else .2)
        for k,(at,v) in enumerate(((.75,.08),(1,.17),(1.75,.08),(2,.12),(3,.18),(3.5,.12),(3.75,.09))):
            if full or k in(1,4): mid_(t+at*q+rng.uniform(-.006,.006),v,(-.45,.45)[k%2],74 if k%2 else 86)
        if b>=8:
            for k in range(8): rim(t+k*q/2+rng.uniform(-.005,.005),.028 if k%2 else .018,.55 if k%2 else -.55)
        if end:
            for k in range(8): mid_(t+3*q+k*q/8,.05+.018*k,-.6+k*.17,96-k*2)
        # a low breath under it all
    for b in range(0,16,2):
        n=(38,38,39,38,38,36,39,38)[b//2]; m.add(choir(M(n),2*bar+1,1.2,1.4,'o',8),b*bar-.1,.042,wet=.9); m.add(choir(M(n-12+(7 if b%8==6 else 0)),2*bar+1,1.2,1.4,'o',8),b*bar-.1,.036,wet=.7)
    # the chant: three calls and an answer. It comes in after four bars
    say=[(0,.62,0),(1,.3,0),(1.5,.55,0),(2.5,.3,1),(3,.62,0)]; ans=[(0,.62,0),(1,.3,3),(1.5,.55,1),(2.5,1.25,0)]
    for b in range(4,16):
        t=b*bar; S=ans if b%4==3 else say
        for at,l,d in S:
            n=38+d; w=1.15 if at==0 else 1.; m.add(hoh(M(n),l*q+.12,hi='o',to='a' if l>.5 else None),t+at*q,.082*w,wet=.5); m.add(hoh(M(n+12),l*q+.12),t+at*q,.03*w,wet=.6)
            if b>=8: m.add(hoh(M(n+7),l*q+.12),t+at*q,.038*w,wet=.6)
    ring(m,'menu-warot',L,t60=2.6,bright=.5,drive=.9,low=28)
if __name__=='__main__':
    for k in sys.argv[1:] or['t','w']: {'t':taroker,'w':warot}[k]()
