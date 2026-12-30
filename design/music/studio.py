# A small orchestra. Every instrument is worked out from scratch, so nothing here belongs to anyone else
import numpy as np
from scipy.signal import butter,sosfilt,sosfiltfilt,fftconvolve
SR=44100; rng=np.random.default_rng(7); TAU=2*np.pi
N_={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def hz(n):
    if not isinstance(n,str): return float(n)
    k=N_[n[0]]; i=1
    while n[i] in '#b': k+=1 if n[i]=='#' else -1; i+=1
    return 440*2**((k+12*(int(n[i:])+1)-69)/12)
def T(l): return np.arange(int(l*SR))/SR
def filt(x,f,kind='low',o=2,ax=-1): return sosfilt(butter(o,np.clip(np.array(f)/(SR/2),1e-4,.999),kind,output='sos'),x,axis=ax)
def adsr(n,a,d,s,r,curve=1.):      # attack, decay to s, release at the end, in seconds
    t=np.arange(n)/SR; L=n/SR; e=np.where(t<a,(t/max(a,1e-4))**curve,s+(1-s)*np.exp(-(t-a)/max(d,1e-4))); return e*np.clip((L-t)/max(r,1e-4),0,1)
def pan(x,p): a=(p+1)*np.pi/4; return np.stack([x*np.cos(a),x*np.sin(a)])
class Mix:
    def __init__(s,l,wet=.28): s.d=np.zeros((2,int((l+.5)*SR))); s.w=np.zeros_like(s.d); s.l=l; s.wet=wet; s.auto=[(0,0)]
    def add(s,x,at=0,v=1.,p=0.,wet=None):
        if x.ndim==1: x=pan(x,p)
        w=max(64,int(.05*SR)); e=(x**2).mean(0); c=np.cumsum(np.pad(e,(1,0))); q=c[w:]-c[:-w] if len(c)>w else c[-1:]; x=x*(.2/max(np.sqrt(q.max()/w),1e-7))      # v now means the same loudness for every instrument
        i=int(at*SR); 
        if i<0: x=x[:,-i:]; i=0
        n=min(x.shape[1],s.d.shape[1]-i)
        if n>0: s.d[:,i:i+n]+=x[:,:n]*v; s.w[:,i:i+n]+=x[:,:n]*v*(s.wet if wet is None else wet)
        return s
def shape(m,*pts): m.auto=list(pts); return m      # loudness over time, in dB
def hall(x,t60=2.7,bright=.55,pre=.022):
    r=np.random.default_rng(3); n=int(t60*1.15*SR); t=np.arange(n)/SR; ir=np.zeros((2,n))
    for lo,hi,k in((150,420,.8),(420,900,.95),(900,2800,.85),(2800,7000,.6),(7000,14000,.35)):
        w=r.standard_normal((2,n)); w=filt(w,(lo,hi),'band'); w/=w.std(); ir+=w*np.exp(-6.9*t/(t60*k))*((1.0 if lo>800 else .5))
    ir*=np.minimum(1,t/.03); 
    for d,g in((.011,.8),(.019,.6),(.027,.7),(.041,.5),(.057,.4)): ir[0,int(d*SR)]+=g*18; ir[1,int(d*1.13*SR)]+=g*18
    ir/=np.sqrt((ir**2).sum()/2); ir=np.pad(ir,((0,0),(int(pre*SR),0))); return np.stack([fftconvolve(x[c],ir[c])[:x.shape[1]] for c in(0,1)])
# ---- instruments: note, length, options -> mono or stereo wave
def saws(f,l,vo=6,det=9,bright=None,vib=0,vr=5.4,odd=1.,on=.02):
    """several players on one note; bright(t) is where the tone starts to darken, in Hz"""
    t=T(l); o=np.zeros((2,len(t))); B=bright(t) if callable(bright) else np.full_like(t,bright or 2500)
    for v in range(vo):
        q=f*2**((rng.normal()*det*.6)/1200); d=rng.uniform(0,on); ph=TAU*q*np.maximum(t-d,0)+rng.uniform(0,TAU); vb=vib/1200*np.log(2)*np.clip((t-.25)/.4,0,1); dr=np.cumsum(rng.standard_normal(len(t)//512+2))*.0009; ph+=q*TAU/(TAU*vr)*vb*np.sin(TAU*vr*(1+rng.normal()*.05)*t+rng.uniform(0,6))+np.interp(np.arange(len(t)),np.arange(len(dr))*512,dr)*6
        x=np.zeros(len(t)); K=min(int(15000/q),46)
        for k in range(1,K+1): x+=np.sin(k*ph)/k*(1 if k%2 else odd)/(1+(k*q/B)**2.6)
        o+=pan(x,rng.uniform(-.75,.75))
    return o/np.sqrt(vo)
def brass(n,l,v=1.,a=.05,peak=2600,vo=5,rel=.25):
    f=hz(n); e=lambda t:260+f+(peak*v)*np.minimum(1,(t/a)**.8 if a>0 else 1)*(.42+.58*np.exp(-np.maximum(t-a,0)/.5)); x=saws(f,l,vo,8,e,vib=5,on=.018); x=np.tanh(x*1.5)*.7; return x*adsr(x.shape[1],a,.7,.62,rel,.7)
def swellb(n,l,peak=2600,vo=5):      # brass that grows to its last moment
    f=hz(n); x=saws(f,l,vo,8,lambda t:200+f*.6+peak*(t/l)**2.2,vib=4); x=np.tanh(x*1.5)*.7; return x*(.12+.88*(np.arange(x.shape[1])/x.shape[1])**1.8)*adsr(x.shape[1],.06,1,1,.03)
def strings(n,l,a=.25,rel=.4,bright=2200,trem=0,vo=8): f=hz(n); x=saws(f,l,vo,11,bright,vib=9,vr=5.8); x*=adsr(x.shape[1],a,2,.85,rel); t=T(l); return x*(1-.55*(.5+.5*np.sin(TAU*trem*t))) if trem else x
FORM={'a':((730,90,1),(1150,110,.55),(2800,170,.28),(3500,220,.18),(4900,300,.08)),'o':((400,70,1),(780,90,.42),(2600,170,.1),(3300,200,.06),(4700,300,.02))}
def choir(n,l,a=.35,rel=.6,v='a',vo=7,to=None):      # voices: a buzzing source shaped by the resonances of a mouth
    f=hz(n); s=saws(f,l,vo,14,9000,vib=26,vr=5.5,on=.07); hi=1.18 if f>300 else 1.; o=np.zeros_like(s)
    def shape(q): 
        r=np.zeros_like(s)
        for c,bw,g in FORM[q]: r+=filt(s,(max(60,c*hi-bw),c*hi+bw),'band',1)*g
        return r
    o=shape(v)
    if to: k=np.clip(T(l)/l*1.4-.1,0,1)**1.5; o=o*(1-k)+shape(to)*k
    air=filt(rng.standard_normal(s.shape),(1800,6000),'band')*.012; return (o*1.7+air)*adsr(s.shape[1],a,3,.9,rel,1.3)
def taiko(f=62,l=1.3,hard=1.):
    t=T(l); ph=TAU*(f*t+f*1.15*.035*(1-np.exp(-t/.035))); x=np.sin(ph)*np.exp(-t/.33)+.42*np.sin(ph*1.59+1)*np.exp(-t/.16)+.24*np.sin(ph*2.3+2)*np.exp(-t/.09); s=rng.standard_normal(len(t)); x+=filt(s,(180,1400),'band')*np.exp(-t/.028)*.75*hard+filt(s,(2200,6500),'band')*np.exp(-t/.008)*.55*hard; return np.tanh(x*1.7)*.8
def drums(l=1.8,f=56,hard=1.):      # a row of them together
    o=np.zeros((2,int((l+.1)*SR)))
    for i in range(5): x=taiko(f*(1+rng.normal()*.05)*(1 if i<3 else 1.5),l,hard); d=int(rng.uniform(0,.014)*SR); o[:,d:d+len(x)]+=pan(x,(i-2)*.4)
    return o*.55
def sub(f0=78,f1=27,l=2.4,d=.8): t=T(l); return np.tanh(1.6*np.sin(TAU*(f1*t+(f0-f1)*.22*(1-np.exp(-t/.22))))*np.exp(-t/d)*np.minimum(1,t/.004))
METAL=np.array([1,1.34,1.79,2.13,2.61,3.17,3.71,4.29,5.03,5.93,6.71,7.9])
def crash(l=3.6,d=1.1,lo=2600): t=T(l); s=filt(rng.standard_normal((2,len(t))),lo,'high'); m=sum(np.sin(TAU*387*k*t+rng.uniform(0,6))*np.exp(-t/(d*.7/k**.4)) for k in METAL)*.05; return s*np.exp(-t/d)*(.5+.5*np.exp(-t/.05))*.5+filt(pan(m,0),1200,'high')
def rcym(l,p=2.6): x=crash(l+.4,l*.5,1800)[:,:int(l*SR)][:,::-1]; k=(np.arange(x.shape[1])/x.shape[1])**p; return x/np.abs(x).max()*k
def riser(l,f0=180,f1=1400,noise=1.):
    t=T(l); k=t/l; f=f0*(f1/f0)**(k**1.5); ph=TAU*np.cumsum(f)/SR; x=sum(np.sin(ph*m+j)/m for j,m in enumerate((1,1.005,2,3.01))); s=rng.standard_normal((2,len(t))); a=filt(s,(300,1500),'band')*(1-k)+filt(s,(1500,7500),'band')*k; return (pan(x*.16,0)+a*.55*noise)*k**2.1
def bell(f,l=2.,d=.7,hard=1.): f=hz(f); t=T(l); return (np.sin(TAU*f*t)*np.exp(-t/d)+.34*np.sin(TAU*f*2.756*t)*np.exp(-t/(d*.34))*hard+.15*np.sin(TAU*f*5.404*t)*np.exp(-t/(d*.14))*hard+.2*np.sin(TAU*f*2.003*t)*np.exp(-t/(d*.6)))*np.minimum(1,t/.002)
def harp(f,l=1.6,d=.45): f=hz(f); t=T(l); return sum(np.sin(TAU*f*k*(1+.0004*k*k)*t)/k**1.5*np.exp(-t*(1+.55*k)/d/1.6) for k in range(1,11))*np.minimum(1,t/.0025)
def organ(n,l,a=.09,rel=.5,full=1.):
    f=hz(n); t=T(l); o=np.zeros((2,len(t)))
    for m,g in((.5,.5),(1,1),(2,.72),(3,.34),(4,.42),(6,.16),(8,.24*full),(12,.07*full),(16,.09*full)):
        if f*m>12000: continue
        for c in(0,1): q=f*m*(1+(c-.5)*.0016+rng.normal()*.0004); o[c]+=g*np.sin(TAU*q*t+rng.uniform(0,6)+.05*np.sin(TAU*.7*t+c))
    s=saws(f,l,2,3,1500+1800*full,odd=.9)*.22*full; ch=filt(rng.standard_normal(o.shape),(f*2,min(f*7,9000)),'band')*np.exp(-t/.03)*.12; return (o*.34+s+ch)*adsr(len(t),a,4,.95,rel)
def braam(n,l,v=1.,rel=.8,open_=2200):      # the great low horn
    f=hz(n); t=T(l); e=lambda t:150+open_*v*np.minimum(1,t/.07)*np.exp(-t/(l*.42))+120; x=sum(saws(f*m,l,5,13,e,on=.012)*g for m,g in((1,1.),(2,.85),(3,.35),(4,.28))); x=x*(1+.32*np.sin(TAU*31*t)*np.exp(-t/.9)); x=np.tanh(x*2.4)*.62; return x*adsr(x.shape[1],.012,l*.5,.45,rel)
def theremin(pts,l,v=1.,vib=38):      # one voice sliding between notes: [(time, note, loudness)]
    t=T(l); tt=[p[0] for p in pts]; lf=np.interp(t,tt,[np.log2(hz(p[1])) for p in pts]); k=int(.09*SR); w=np.hanning(k); w/=w.sum(); lf=np.convolve(np.pad(lf,k//2,mode='edge'),w,'same')[k//2:k//2+len(t)]; am=np.interp(t,tt,[p[2] for p in pts]); am=np.convolve(np.pad(am,k//2,mode='edge'),w,'same')[k//2:k//2+len(t)]; f=2**(lf+vib/1200*np.sin(TAU*6.1*t+.6*np.sin(TAU*.6*t))); ph=TAU*np.cumsum(f)/SR; x=np.sin(ph)+.36*np.sin(2*ph)+.17*np.sin(3*ph)+.07*np.sin(4*ph)+.03*np.sin(6*ph); return np.tanh(x*.9)*am*v
def roll(l,f=74,p=1.6):      # timpani roll that grows
    o=np.zeros((2,int((l+.8)*SR))); t_=0; i=0
    while t_<l: x=taiko(f*(1.0 if i%2 else 1.012),.8,.35); k=(.1+.9*(t_/l)**p); d=int(t_*SR); n=min(len(x),o.shape[1]-d); o[:,d:d+n]+=pan(x[:n]*k,.25 if i%2 else -.25); t_+=rng.uniform(.052,.064); i+=1
    return o*.42
def ting(l=.5): return bell(2400,l,.1)
def master(m,name,peak=.93,drive=1.,t60=2.7,fade=.5,bright=.55,low=32):
    n=m.d.shape[1]; t=np.arange(n)/SR; g=10**(np.interp(t,[p[0] for p in m.auto],[p[1] for p in m.auto])/20); k=np.hanning(int(.012*SR)); g=np.convolve(np.pad(g,len(k)//2,mode='edge'),k/k.sum(),'same')[len(k)//2:len(k)//2+n]
    x=m.d*g+hall(m.w*g,t60)*.62; x=x[:,:int(m.l*SR)]; x=filt(x,low,'high')
    lo=filt(x,150,'low',1); hi=filt(x,1500,'high',1); air=filt(x,5500,'high',1); x=x-lo*.42+hi*1.25+air*1.1      # less rumble, more edge
    p=np.percentile(np.abs(x),99.7); x=x/max(p,1e-6)*.72*drive; x=np.where(np.abs(x)<.6,x,np.sign(x)*(.6+.4*np.tanh((np.abs(x)-.6)/.4))); q=int(fade*SR)
    if q: x[:,-q:]*=np.linspace(1,0,q)**1.5
    return x*peak/max(np.abs(x).max(),1e-6)
