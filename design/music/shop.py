# the shop: a second part for each menu piece, with the same length, tempo and chords. The menu's own part goes on far away, as if outside the tent, and this lies over it
from menu import *
def box(f,l=1.6,v=1.):      # a music box: a short bright bell with a soft wooden knock
    x=bell(f,l,1.15,.16); return x*v
def pipe(f,l): return organ(f,l+.1,.02,.09,.02)      # a fairground organ, short notes
def taroker():
    B=8.; L=8*B; q=B/12; m=Mix(L+8,wet=.5); m.d=np.zeros((2,int((L+9)*SR))); m.w=np.zeros_like(m.d)
    ch=[(38,[57,62,65]),(34,[58,62,65]),(43,[58,62,67]),(45,[57,61,64]),(41,[57,60,65]),(36,[55,60,64]),(34,[58,62,65]),(33,[57,61,64])]
    # twelve beats to a chord: four small bars of a waltz. Beat, note, length
    tune=[[(0,74,2),(2,77,1),(3,81,2),(5,79,1),(6,77,1),(7,76,1),(8,74,1),(9,69,3)],[(0,70,2),(2,74,1),(3,77,2),(5,76,1),(6,74,3),(9,70,2),(11,72,1)],[(0,74,2),(2,79,1),(3,82,2),(5,81,1),(6,79,1),(7,77,1),(8,75,1),(9,74,3)],[(0,73,2),(2,76,1),(3,79,2),(5,77,1),(6,76,3),(9,69,2),(11,73,1)],
          [(0,74,1),(1,77,1),(2,81,1),(3,84,2),(5,81,1),(6,77,3),(9,81,2),(11,79,1)],[(0,76,2),(2,79,1),(3,84,2),(5,82,1),(6,79,1),(7,76,1),(8,79,1),(9,72,3)],[(0,74,2),(2,70,1),(3,77,2),(5,74,1),(6,82,2),(8,81,1),(9,77,2),(11,74,1)],[(0,76,2),(2,74,1),(3,73,2),(5,76,1),(6,69,3),(9,73,1),(10,76,1),(11,79,1)]]
    for i,(b,v) in enumerate(ch):
        t=i*B
        for k in range(12):
            a=t+k*q+rng.uniform(-.008,.008)
            if k%3==0: m.add(harp(M(b if k%6==0 else b+7 if i not in(3,7) else b+7),1.6,.6),a,.085,wet=.5)
            else:
                for j,n in enumerate(v): m.add(harp(M(n),.7,.55),a+j*.008,.02 if k%3==1 else .016,p=(j-1)*.35,wet=.6)
        for k,n,l in tune[i]:
            a=t+k*q+rng.uniform(-.006,.012); m.add(box(M(n),1.1+l*.5),a,.05,p=.18,wet=.9)
            if i>=4 and l>=2: m.add(box(M(n+12),1.2),a+.02,.012,p=-.3,wet=1.2)
            if i in(2,3,6,7): m.add(pipe(M(n-12),l*q*.8),a,.019,p=-.35,wet=.8)
    ring(m,'shop-taroker',L,peak=.72,t60=3.,bright=.5,drive=.7,low=40)
def warot():
    bpm=80; q=60/bpm; bar=4*q; L=16*bar; m=Mix(L+8,wet=.4); m.d=np.zeros((2,int((L+9)*SR))); m.w=np.zeros_like(m.d)
    ch=[(38,[57,62,65]),(38,[57,62,65]),(39,[58,63,67]),(38,[57,62,65]),(38,[57,62,65]),(43,[58,62,67]),(45,[57,61,64]),(38,[57,62,65])]*2
    # a crooked little march. Beat, note, length in beats
    A=[(0,74,.5),(.5,73,.5),(1,74,.5),(1.5,77,.5),(2,81,1),(3,77,1)]; B_=[(0,79,.5),(.5,77,.5),(1,76,.5),(1.5,77,.5),(2,74,1.5)]; C=[(0,75,.5),(.5,74,.5),(1,75,.5),(1.5,79,.5),(2,82,1),(3,79,1)]; D=[(0,81,.5),(.5,79,.5),(1,77,.5),(1.5,76,.5),(2,74,1.5)]
    E=[(0,79,.5),(.5,78,.5),(1,79,.5),(1.5,82,.5),(2,86,1),(3,82,1)]; F=[(0,85,.5),(.5,82,.5),(1,81,.5),(1.5,79,.5),(2,76,1),(3,73,1)]
    T_=[A,B_,C,D,A,E,F,[(0,74,1),(1,69,.5),(1.5,73,.5),(2,74,1.5)]]*2
    for b,(r,v) in enumerate(ch):
        t=b*bar
        for k in range(4):
            a=t+k*q+rng.uniform(-.006,.006)
            if k%2==0: m.add(harp(M(r if k==0 else r-5 if r!=45 else r-5),1.2,.7),a,.1,wet=.35); m.add(filt(taiko(70,.5,.6),900,'low'),a,.07,wet=.3)
            else:
                for j,n in enumerate(v): m.add(pipe(M(n),q*.32),a,.024,p=(j-1)*.4,wet=.5)
            m.add(filt(taiko(260,.12,1.7),(2500,9000),'band'),a+q/2,.022,p=.4,wet=.5)
        for k,n,l in T_[b]:
            a=t+k*q+rng.uniform(-.004,.01); m.add(box(M(n),.9+l*.5),a,.044,p=.2,wet=.7)
            if b>=8: m.add(pipe(M(n-12),l*q*.7),a,.026,p=-.3,wet=.6)
            if b%4==3 and l>1: m.add(box(M(n+12),1.2),a+q,.014,p=-.5,wet=1.2)
    ring(m,'shop-warot',L,peak=.72,t60=1.8,bright=.55,drive=.8,low=40)
if __name__=='__main__': taroker(); warot()
