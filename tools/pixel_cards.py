"""Draws the playing cards: flat one-colour pixel art on a 100 x 140 pixel grid, saved 8 times larger.

  pip install numpy pillow fonttools
  python tools/pixel_cards.py

Change COL for the suit colours, shape() for the plain marks in the middle, PIP and ICON for the small and big suit symbols, back_taroker() and back_warot() for the
backs. Copy and change these to make new card designs for the shop.
"""
import numpy as np, os, shutil
from PIL import Image
from fontTools.ttLib import TTFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
t=TTFont(os.path.join(ROOT, 'reference/fonts/MostWave.ttf'));gl=t['glyf'];c=t.getBestCmap()
AL=TTFont(os.path.join(ROOT, 'public/fonts/Alagard.ttf')); AC=AL.getBestCmap()
def ras(name,u=29.8,gl=gl):
    g=gl[name]; co,ends,_=g.getCoordinates(gl); co=np.array(co,float); 
    x0=co[:,0].min(); X=np.round((co[:,0]-x0)/u); y=np.round(co[:,1]/u); y1=int(y.max());W=int(X.max());H=y1-int(y.min())
    P0=np.stack([X,y1-y],1); yy,xx=np.mgrid[0:H,0:W]; px=xx+.5;py=yy+.5; wn=np.zeros((H,W),int); s=0
    for e in ends:
        P=P0[s:e+1];s=e+1
        for (ax,ay),(bx,by) in zip(P,np.roll(P,-1,0)):
            if ay==by: continue
            cond=((ay<=py)&(by>py))|((by<=py)&(ay>py)); xi=ax+(py-ay)*(bx-ax)/(by-ay); wn+=np.where(cond&(xi>px),int(np.sign(by-ay)),0)
    return wn!=0, y1   # rows above baseline

A=lambda s:np.array([[ch=='#' for ch in r] for r in s.strip('\n').split('\n')])
SEVEN=A("""
..#.........#.
.##......####.
#############.
##############
#############.
############..
##....######..
#.....#####...
#....######...
.....#####....
....######....
....#####.....
...######.....
...######.....
..######......
..######......
..######......
.#######......
.#######......
.#######......
..######......
...###........
....#.........""")
FOUR=A("""
........##......
.......####.....
......######....
......######....
.....#######....
.....#.#####....
....##.#####....
....##.#####....
...##..#####....
...##..#####....
..##...#####....
..##...#####....
.##....#####....
.###############
################
################
.##############.
.......#####....
.......#####....
......#######...
.....########...
.......###......
........#.......""")
KING=A("""
...#........#....
..####....####...
.######..######..
########.#####...
.#####...#####...
.#####..#####....
.#####..#####....
.#####.#####.....
.#####.####......
.##########......
.#########.......
.########........
.#########.......
.##########......
.#####.#####.....
.#####.#####.....
.#####..#####....
.#####..#####....
.#####...#####...
#######..######..
.######...######.
..###......###...
...#........#....""")
REDRAWN={'7':SEVEN,'4':FOUR,'K':KING}   # clearer than the font's own
ICON=dict(cups=A("""
..#############..
..#############..
..#############..
..#############..
..#############..
...###########...
...###########...
....#########....
.....#######.....
......#####......
.......###.......
.......###.......
......#####......
.......###.......
.......###.......
.....#######.....
....#########...."""),swords=A("""
.............####
............#####
...........#####.
..........#####..
.........#####...
........#####....
.......#####.....
......#####......
.##..#####.......
.########........
..######.........
...####..........
..######.........
.###.####........
###...###........
##...............
................."""),pentagrams=A("""
.....#######.....
...###.....###...
..##....#....##..
.##.....#.....##.
.#.....###.....#.
##.....###.....##
#...#########...#
#....#######....#
#.....#####.....#
#.....#####.....#
#....#######....#
##...###.###...##
.#...#.....#...#.
.##...........##.
..##.........##..
...###.....###...
.....#######....."""),wands=A("""
......#..........
.....###.....#...
....#####...###..
...#######...#...
....#####........
.....###.........
......#......#...
.....###....###..
.....###.....#...
.....###.........
.....###.........
.....###.........
.....###.........
.....###.........
.....###.........
.....###.........
....#####........"""),joker=A("""
........#........
..#.....#.....#..
..##...###...##..
...##.......##...
.....#######.....
...####...####...
..###..###..###..
.###..#####..###.
###..###.###..###
.###..#####..###.
..###..###..###..
...####...####...
.....#######.....
...##.......##...
..##...###...##..
..#.....#.....#.."""))
hx=lambda s:tuple(int(s[i:i+2],16) for i in(1,3,5))
RED,BLUE,BLACK,PURPLE,PAPER=map(hx,('#c51108','#1053b2','#2a2532','#7a1fa8','#fbf1de'))
COL=dict(taroker=dict(pentagrams=RED,cups=BLUE,swords=BLACK,wands=PURPLE),warot=dict(swords=RED,pentagrams=RED,cups=BLACK,wands=BLACK))
W=100; TALL=165                # playing cards are 140 pixels tall, tarots 165
def size(h):
    global H,yy,xx; H=h; yy,xx=np.mgrid[0:H,0:W]
size(140)
def blit(a,m,x,y,col): hh,ww=m.shape; a[y:y+hh,x:x+ww][m]=col
def ring(o,cut):
    x=np.minimum(xx,W-1-xx)-o; y=np.minimum(yy,H-1-yy)-o; return (x>=0)&(y>=0)&~((x<cut)&(y<cut))
def border(a,col):
    a[ring(3,5)&~ring(5,5)]=col
    for x,y in((4,4),(W-7,4),(4,H-7),(W-7,H-7)): a[y:y+3,x:x+3]=col
def rank(r):
    if r in REDRAWN: return REDRAWN[r]
    if r=='10':
        o,z=ras('one')[0],ras('zero')[0]; z=np.vstack([np.zeros((23-z.shape[0],z.shape[1]),bool),z]); return np.hstack([o,np.zeros((23,1),bool),z])
    return ras({'2':'two','3':'three','5':'five','6':'six','8':'eight','9':'nine'}.get(r,r))[0]
def corners(a,parts,col):
    t=np.zeros((H,W),bool)
    for m,cx,y in parts: blit(t,m,max(8,cx-m.shape[1]//2),y,True)
    for m in(t,t[::-1,::-1]): a[m]=col
def middle(a,icon,col,k=3):
    m=np.kron(ICON[icon],np.ones((k,k),bool)); r=np.where(m.any(1))[0]; c=np.where(m.any(0))[0]; m=m[r[0]:r[-1]+1,c[0]:c[-1]+1]
    blit(a,m,(W-m.shape[1])//2,(H-m.shape[0])//2,col)
def face(): a=np.zeros((H,W,3),np.uint8); a[:]=PAPER; return a
# the suit symbols under each rank, 13 pixels square
PIP=dict(cups=A("""
.###########.
.###########.
.###########.
..#########..
..#########..
...#######...
....#####....
.....###.....
......#......
......#......
.....###.....
....#####....
..#########.."""),swords=A("""
..........###
.........####
........####.
.......####..
......####...
.##..####....
..######.....
...####......
...#####.....
..##..##.....
.##....#.....
##...........
#............"""),pentagrams=A("""
....#####....
..##.....##..
.#....#....#.
.#....#....#.
#....###....#
#.#########.#
#...#####...#
#...#####...#
#..###.###..#
.#.#.....#.#.
.#.........#.
..##.....##..
....#####...."""),wands=A("""
....#........
...###.....#.
..#####...###
...###.....#.
....#........
...###.......
...###...#...
...###..###..
...###...#...
...###.......
...###.......
...###.......
..#####......"""))
# the plain marks counted in the middle of the cards: swords are diamonds, cups circles, pentagrams stars, wands crosses
def star(n):
    return {11:A("""
.....#.....
.....#.....
....###....
....###....
###########
.#########.
..#######..
...#####...
..#######..
..###.###..
.##.....##."""),9:A("""
....#....
....#....
...###...
#########
.#######.
..#####..
..#####..
.###.###.
.#.....#."""),7:A("""
...#...
...#...
#######
.#####.
..###..
.##.##.
.#...#.""")}[n]
def shape(s,n):
    """a suit mark, 7, 9 or 11 pixels wide"""
    j,i=np.mgrid[0:n,0:n]; c=(n-1)/2; X,Y=abs(i-c),abs(j-c)
    if s=='swords': return X+Y<=c
    if s=='cups': return X*X+Y*Y<=(c+.25)**2
    if s=='wands': w={7:1,9:1,11:1}[n]; return (X<=w)|(Y<=w)
    return star(n)
def small(text,gap=1):
    """Alagard at its own pixel size, for the little labels on face cards and Aces"""
    t=[ras(AC[ord(ch)],64,AL['glyf']) for ch in text]; top=max(b for _,b in t); low=max(g.shape[0]-b for g,b in t); m=np.zeros((top+low,sum(g.shape[1]+gap for g,_ in t)-gap),bool); x=0
    for g,b in t: m[top-b:top-b+g.shape[0],x:x+g.shape[1]]|=g; x+=g.shape[1]+gap
    return m
def put(a,m,cx,cy,col): blit(a,m,int(round(cx-m.shape[1]/2)),int(round(cy-m.shape[0]/2)),col)
def pips(n):
    L,R=(41,59) if n==10 else (39,61); row=lambda *y:[(x,v) for v in y for x in(L,R)]
    return {2:[(50,46),(50,94)],3:[(50,42),(50,70),(50,98)],4:row(46,94),5:row(46,94)+[(50,70)],6:row(42,70,98),7:row(42,70,98)+[(50,56)],8:row(42,70,98)+[(50,56),(50,84)],
            9:row(34,58,82,106)+[(50,70)],10:row(34,58,82,106)+[(50,46),(50,94)]}[n]
def lay(a,suit,n,col):
    for x,y in (pips(n) if type(n) is int else n): m=shape(suit,11); blit(a,m[::-1,::-1] if y>70 else m,x-5,y-5,col)
class Fig:
    """half of a Warot face card in ink and paper only, 44 wide and 113 tall"""
    def __init__(s): s.v=np.zeros((113,44),np.int8)
    def m(s,pts):
        j,i=np.mgrid[0:113,0:44]; X,Y=i+.5,j+.5; o=np.zeros((113,44),bool)
        for (ax,ay),(bx,by) in zip(pts,pts[1:]+pts[:1]):
            if ay!=by: o^=((ay<=Y)!=(by<=Y))&(X<ax+(Y-ay)*(bx-ax)/(by-ay))
        return o
    def ink(s,pts,halo=True):
        m=s.m(pts); q=np.pad(m,1); near=q[:-2,1:-1]|q[2:,1:-1]|q[1:-1,:-2]|q[1:-1,2:]
        if halo: s.v[near&~m&(s.v>0)]=2
        s.v[m]=1
    def paper(s,pts,line=True):
        m=s.m(pts); q=np.pad(m,1); inn=q[:-2,1:-1]&q[2:,1:-1]&q[1:-1,:-2]&q[1:-1,2:]&m; s.v[m]=1 if line else 2; s.v[inn]=2
    def dots(s,pts,v=1):
        for x,y in pts:
            if 0<=y<113 and 0<=x<44: s.v[y,x]=v
def profile(f,edge,y0,x1):
    """redraws the front of a face as a clean one-pixel line, given its x on each row"""
    n=len(edge); f.v[y0:y0+n,8:x1]=0
    for k,x in enumerate(edge): f.v[y0+k,x:x1]=2; f.v[y0+k,x]=1
    for k in range(1,n):
        p,x=edge[k-1],edge[k]
        if x-p>1: f.v[y0+k,p+1:x]=1
        if p-x>1: f.v[y0+k,x:p]=1
def king():
    f=Fig()
    f.ink([(6,50),(13,41),(20,37),(34,36),(44,41),(44,113),(0,113),(0,58)])
    f.ink([(20,13),(35,13),(37,22),(36,36),(30,40),(22,34)])                       # hair
    f.paper([(14,13),(28,13),(28,24),(26,32),(14,32),(14,27),(9,26),(13,20)])        # face, facing left
    f.paper([(13,29),(19,29),(24,26),(28,22),(30,30),(28,40),(22,48),(16,53),(12,50),(13,42),(11,35)]) # beard
    f.dots([(14+i//4,34+i) for i in range(0,15)]+[(18+i//5,33+i) for i in range(0,14)]+[(23,31+i) for i in range(0,12)])
    f.dots([(13,30),(14,30),(15,30),(16,30),(17,29)]); f.dots([(15,31),(16,31)],2)
    profile(f,[14,14,14,13,13,13,12,11,10,9,9,11,13],13,27)
    f.dots([(16,19),(17,18),(18,18),(19,18),(17,21),(18,21),(17,22),(18,22)])
    f.ink([(12,15),(11,4),(15,8),(18,9),(23,1),(28,9),(31,8),(36,4),(35,15)]); f.dots([(15,12),(16,12),(23,12),(24,12),(31,12),(32,12),(23,5)],2)
    # robe: fur edge
    f.dots([(30+i//2,44+i) for i in range(0,20)]+[(31+i//2,44+i) for i in range(0,20)],2)
    # sword
    f.paper([(2,4),(4,1),(6,4),(6,45),(2,45)]); f.ink([(-1,44),(9,44),(9,47),(-1,47)]); f.ink([(3,46),(6,46),(6,60),(3,60)])
    f.paper([(0,49),(8,49),(9,52),(8,57),(0,57)]); f.dots([(x,y) for y in(51,53,55) for x in range(1,6)])
    return f.v
def queen():
    f=Fig()
    f.ink([(6,52),(13,43),(21,39),(34,38),(44,43),(44,113),(0,113),(0,60)])
    f.ink([(17,12),(31,11),(36,17),(37,28),(40,38),(43,48),(40,56),(33,52),(28,42),(24,34)])
    f.paper([(20,28),(27,28),(28,36),(32,41),(26,46),(17,46),(14,43),(19,37)])       # neck
    f.paper([(14,13),(25,13),(27,20),(26,29),(20,34),(15,34),(14,29),(11,26),(14,21)])
    f.dots([(20,34),(21,33),(22,33),(20,35),(21,34),(22,34),(23,33)],2)
    f.ink([(15,13),(24,12),(29,16),(29,30),(25,30),(24,19)],False)
    profile(f,[15,15,15,14,14,14,13,12,11,11,13,14,14,13,14,14,13,14,14,14,15,16],13,24)
    f.dots([(16,20),(17,19),(18,19),(19,20),(17,21),(18,21),(16,22),(17,22),(18,22)]); f.dots([(15,30),(16,30),(17,30),(15,31),(16,31)])
    f.dots([(17,42),(19,43),(21,43),(23,43),(25,42),(27,41)])
    f.ink([(13,14),(12,5),(16,9),(18,3),(22,9),(25,1),(27,9),(31,4),(32,9),(35,7),(33,14)]); f.dots([(17,11),(22,11),(27,11)],2); f.dots([(12,4),(18,2),(25,0),(31,3)])
    f.dots([(18+2*i,49+(i%2)) for i in range(0,11)],2); f.dots([(18+2*i,52+(i%2)) for i in range(0,5)],2)
    # rose
    f.ink([(1,11),(4,8),(8,8),(11,11),(11,16),(8,19),(4,19),(1,16)],False); f.dots([(4,11),(5,10),(6,10),(7,11),(8,12),(8,13),(7,14),(6,15),(5,15),(4,14),(6,12),(5,13)],2)
    f.ink([(5,19),(7,19),(7,62),(5,62)]); f.ink([(7,42),(10,38),(12,39),(10,44),(7,45)],False); f.ink([(5,37),(1,33),(0,35),(2,39),(5,40)],False)
    f.paper([(2,48),(10,48),(12,51),(10,57),(2,57)]); f.dots([(x,y) for y in(50,52,54) for x in range(3,8)])
    return f.v
def jack():
    f=Fig()
    f.ink([(6,51),(13,42),(20,38),(34,37),(44,42),(44,113),(0,113),(0,60)])
    f.ink([(18,13),(33,13),(37,20),(37,34),(33,37),(26,37),(24,30)])
    f.paper([(20,29),(28,29),(29,37),(33,40),(27,45),(16,45),(14,42),(20,37)])
    f.paper([(15,13),(26,13),(27,22),(26,30),(21,35),(15,35),(15,30),(11,27),(14,21)])
    f.dots([(21,35),(22,34),(23,34),(21,36),(22,35),(23,33)],2)
    f.ink([(20,14),(29,14),(30,34),(26,34),(25,22)],False)
    profile(f,[15,15,15,14,14,14,13,12,11,11,13,14,14,13,14,14,13,14,14,14,15,16],13,24)
    f.dots([(17,19),(18,19),(19,19),(17,21),(18,21),(17,22),(18,22)]); f.dots([(16,31),(17,31),(18,30)])
    f.dots([(17+i,42-(i in(0,11))) for i in range(0,12,2)])
    f.dots([(24,30)],2)
    f.ink([(12,15),(12,11),(17,5),(27,3),(36,6),(39,12),(37,16)]); f.dots([(x,13) for x in range(12,37)],2)
    f.paper([(27,9),(30,3),(37,0),(43,1),(42,7),(36,11),(30,12)]); f.dots([(29+i,10-(i*2)//3) for i in range(12)])
    for k in range(5): f.dots([(20,49+4*k),(21,49+4*k),(20,50+4*k),(21,50+4*k)],2)
    f.dots([(29+i//3,45+i) for i in range(20)]+[(34+i//3,45+i) for i in range(20)],2)
    # halberd
    f.ink([(4,1),(6,1),(6,64),(4,64)]); f.ink([(5,-1),(9,7),(5,14),(1,7)],False); f.dots([(4,y) for y in range(4,11)],2); f.ink([(1,16),(9,16),(9,18),(1,18)],False)
    f.paper([(1,48),(9,48),(11,51),(9,57),(1,57)]); f.dots([(x,y) for y in(50,52,54) for x in range(2,7)])
    return f.v
def broken_crown():
    """a crown snapped in two, its halves tipping apart"""
    S=81; yy_,xx_=np.mgrid[0:S,0:S]; m=np.zeros((S,S),bool)
    def fill(P):
        o=np.zeros((S,S),bool); X,Y=xx_+.5,yy_+.5
        for (ax,ay),(bx,by) in zip(P,P[1:]+P[:1]):
            if ay!=by: o^=((ay<=Y)!=(by<=Y))&(X<ax+(Y-ay)*(bx-ax)/(by-ay))
        return o
    crack=[(1,-13),(-3,-7),(3,-1),(-3,6),(2,11),(-1,18)]
    for side in(-1,1):
        t=np.radians(9*side); at=lambda P:[(40.5+side*4+x*np.cos(t)-y*np.sin(t),40.5+x*np.sin(t)+y*np.cos(t)) for x,y in P]
        m|=fill(at([(-1 if side<0 else 1,-21)]+crack+[(side*27,18),(side*31,-11),(side*22,3),(side*15,-16),(side*7,1)]))
        m&=~fill(at([(side*2,9),(side*34,9),(side*34,11),(side*2,11)]))
        for x,y in((side*31,-14),(side*15,-19)):
            q=at([(x,y)])[0]; m|=(abs(xx_+.5-q[0])+abs(yy_+.5-q[1])<3.2)
        for x in(10,20): q=at([(side*x,14.5)])[0]; m&=~(abs(xx_+.5-q[0])+abs(yy_+.5-q[1])<1.8)
    R,C=np.where(m.any(1))[0],np.where(m.any(0))[0]; return m[R[0]:R[-1]+1,C[0]:C[-1]+1]
def frame(a,col):
    x0,y0=28,13; a[(xx>=x0-2)&(xx<x0+46)&(yy>=y0-1)&(yy<H-y0+1)&~((xx>=x0-1)&(xx<x0+45)&(yy>=y0)&(yy<H-y0))]=col
    for X in(x0-2,x0+45):
        for Y in(y0-1,H-y0): a[Y,X]=PAPER
def court(a,r,suit,col):
    """Warot: two figures turned to the side, split by a slanted sash"""
    v={'K':king,'Q':queen,'J':jack}[r](); j,i=np.mgrid[0:113,0:44]; d=(j-56)+.62*(i-21.5)
    out=np.where(d<0,v,v[::-1,::-1]); out[abs(d)<9.4]=1; out[abs(d)<8]=2; part=a[14:127,28:72]; part[:]=PAPER; part[out==1]=col
    put(a,shape(suit,9),50,70.5,col)
    for k in(-1,1): put(a,shape(suit,7),50+k*15,70.5-k*9.3,col)
def value(a,r,suit,col):
    """Taroker J, Q, K: a bar with the value, and that many marks around it. As on a 7, an odd one goes on top"""
    a[62:78,27:73]=col; put(a,small({'J':'11','Q':'12','K':'13'}[r]),50,70,PAPER)
    rows=lambda ys,mid=():[(x,y) for y in ys for x in(36,64)]+[(50,y) for y in mid]
    top,low=(24,38,52),(88,102,116)
    lay(a,suit,{'J':rows(top)+rows((88,116),(102,)),'Q':rows(top)+rows(low),'K':rows(top,(38,))+rows(low)}[r],col)
def ace(a,suit,col,game):
    if game=='warot':                   # the crown breaker
        put(a,broken_crown(),50,70,col); return
    big=ICON[suit].copy()
    if suit=='wands': big[:,np.where(big[-6:].any(0))[0][-1]+2:]=False    # no sparkles, they look like extra crosses
    big=np.kron(big,np.ones((2,2),bool)); R,C=np.where(big.any(1))[0],np.where(big.any(0))[0]; put(a,big[R[0]:R[-1]+1,C[0]:C[-1]+1],50+(suit=='swords'),70-(suit=='swords'),col)
    for k in range(11):                 # worth 11
        t=2*np.pi*k/11; put(a,shape(suit,9),50.5+29*np.sin(t),69.5-29*np.cos(t),col)
def card(r,suit,col,game):
    a=face(); border(a,col); k_=rank(r); corners(a,[(k_,16 if r!='10' else 20,9),(PIP[suit],16,9+k_.shape[0]+3)],col)
    if r=='A': ace(a,suit,col,game)
    elif r in 'JQK':
        frame(a,col)
        if game=='warot': court(a,r,suit,col)
        else: value(a,r,suit,col)
    else: lay(a,suit,int(r),col)
    return a
def eye():
    """the Joker: a watching eye with a star in it, one colour"""
    Hh,Ww=61,65; y,x=np.mgrid[0:Hh,0:Ww]; cx,cy=32,31; X=np.abs(x-cx); t=np.zeros((Hh,Ww),bool)
    up=cy-17.5*np.cos(np.clip(X/30.5,0,1)*np.pi/2)**.9; lo=cy+15*np.cos(np.clip(X/30.5,0,1)*np.pi/2)**.95
    inside=(y>=up)&(y<=lo)&(X<=30); iu=cy-13.2*np.cos(np.clip(X/27,0,1)*np.pi/2)**.95; il=cy+12*np.cos(np.clip(X/27,0,1)*np.pi/2); white=(y>iu)&(y<il)&(X<26)
    t=inside&~white; r=np.hypot(x-cx,(y-cy+.6)); iris=(r<11.6)&(y>iu-1)&(y<il+1); t|=iris; t&=~((r<9.4)&(r>=8.0)&white)
    # pupil: a four-pointed star left light
    d=(X/2.6+np.abs(y-cy+.6)/7.2); st=(d<1)|((np.abs(y-cy+.6)/2.6+X/7.2)<1)
    t&=~(st&(r<8))
    # lashes above, short ones below
    for a in(-62,-40,-20,0,20,40,62):
        A=np.radians(a); L=(12 if a==0 else 10 if abs(a)==20 else 8.5); 
        for k in np.arange(0,L,.25):
            bx=cx+np.sin(A)*31*(.98); by=cy-17.5*np.cos(np.clip(abs(bx-cx)/30.5,0,1)*np.pi/2)**.9-2.6
            px=bx+np.sin(A)*k; py=by-np.cos(A)*k*.98; w=max(0,1.35*(1-k/L)+.35)
            t|=np.hypot(x-px,y-py)<=w
    for a in(-42,-21,0,21,42):
        A=np.radians(a); L=7 if a else 9
        for k in np.arange(0,L,.25):
            bx=cx+np.sin(A)*32; by=cy+15*np.cos(np.clip(abs(bx-cx)/30.5,0,1)*np.pi/2)**.95+2.6; w=max(0,1.2*(1-k/L)+.3); t|=np.hypot(x-(bx+np.sin(A)*k*.9),y-(by+np.cos(A)*k))<=w
    return t
def joker(col):
    a=face(); border(a,col); corners(a,[(ICON['joker'],17,10)],col); put(a,eye(),50,70,col); return a
def back_taroker():
    bg,arc,line=hx('#0d0d0f'),hx('#2c2c31'),hx('#fbf1de'); a=np.zeros((H,W,3),np.uint8); a[:]=bg
    oy=(-(H//2-10))%40; cx,cy=xx//20,(yy+oy)//20; u,v=xx%20+.5,(yy+oy)%20+.5; flat=(cx+cy)%2==0
    d=np.where(flat,np.minimum(np.hypot(u-10,v),np.hypot(u-10,20-v)),np.minimum(np.hypot(u,v-10),np.hypot(20-u,v-10)))
    a[((d<9.3)&(d>=7.5))|((d<6.1)&(d>=4.3))|((d<2.9)&(d>=1.1))]=arc
    a[~ring(7,5)]=bg; border(a,line); return a
def back_warot():
    gap,dark,stone,edge,rim=map(hx,('#10110e','#2c2d28','#3a3b35','#55564e','#77786e')); rng=np.random.default_rng(5); P=[]; tries=0
    while tries<4000:                                  # loose stones, the same when turned upside down
        p=rng.uniform((2,2),(W-2,H-2)); q=np.array([W,H])-p; tries+=1
        if np.hypot(*(p-q))>17 and all(np.hypot(*(p-o))>17 for o in P): P+=[p,q]
    P=np.array(P); X,Y=xx+.5,yy+.5; X=X+1.3*np.sin(Y/5.1); Y=Y+1.3*np.sin(X/4.3)
    D=np.hypot(X[...,None]-P[:,0],Y[...,None]-P[:,1]); o=np.argsort(D,-1); A_,B_=P[o[...,0]],P[o[...,1]]
    n=B_-A_; n/=np.linalg.norm(n,axis=-1,keepdims=True); m=(A_+B_)/2; e=(m[...,0]-X)*n[...,0]+(m[...,1]-Y)*n[...,1]
    a=np.zeros((H,W,3),np.uint8); a[:]=gap; body=e>1.0; a[body]=stone; a[body&(o[...,0]//2%3==0)]=dark
    a[body&~(np.roll(body,1,0)&np.roll(body,1,1))]=edge
    def cut(o_,c):                                     # rectangle with its corners sliced off
        x=np.minimum(xx,W-1-xx)-o_; y=np.minimum(yy,H-1-yy)-o_; return (x>=0)&(y>=0)&(x+y>=c)
    out,inn=cut(3,3),cut(11,14); fr=out&~inn
    a[~out]=gap; a[fr]=dark; a[fr&~cut(4,3)]=rim; a[fr&cut(10,13)]=gap
    x,y=np.minimum(xx,W-1-xx),np.minimum(yy,H-1-yy); tri=(x>=7)&(y>=7)&(x+y<=20); a[tri]=rim; a[(x>=8)&(y>=8)&(x+y<=19)]=gap
    return a
def word(text,gap=2):
    """Most Wave at its own pixel size"""
    t=[];
    for ch in text:
        g,b=ras(c[ord(ch)]); t.append((g,b))
    top=max(b for _,b in t); low=max(g.shape[0]-b for g,b in t); w=sum(g.shape[1]+gap for g,_ in t)-gap; m=np.zeros((top+low,w),bool); x=0
    for g,b in t: m[top-b:top-b+g.shape[0],x:x+g.shape[1]]|=g; x+=g.shape[1]+gap
    r_=np.where(m.any(1))[0]; return m[r_[0]:r_[-1]+1]
def grow(m,n):
    for i in range(n):
        q=np.pad(m,1); m=q[1:-1,1:-1]|q[:-2,1:-1]|q[2:,1:-1]|q[1:-1,:-2]|q[1:-1,2:]|((i%2==1)&(q[:-2,:-2]|q[2:,2:]|q[:-2,2:]|q[2:,:-2]))
    return m
def place(m,x,y): t=np.zeros((H,W),bool); t[y:y+m.shape[0],x:x+m.shape[1]]=m; return t
def poly(half,y0):
    """fill a left-right symmetrical shape: half = [(half width, y), ...] from top to bottom"""
    t=np.zeros((H,W),bool)
    for (a_,ya),(b_,yb) in zip(half,half[1:]):
        for y in range(ya,yb):
            w=a_+(b_-a_)*(y-ya)/max(1,yb-ya); w=int(round(w)); t[y0+y,50-w:50+w]=True
    return t
def tarot_taroker(icon=True):
    size(TALL); a=back_taroker(); bg,ink=hx('#0d0d0f'),hx('#fbf1de'); T=word('Tarot'); txt=place(T,(W-T.shape[1])//2,(H-T.shape[0])//2-(4 if icon else 0)); lines=None
    if icon:
        y=28; ring_=np.hypot(xx-49.5,yy-(y+4))<4.9; hole=np.hypot(xx-49.5,yy-(y+4))<2.4
        s=ring_|poly([(2,9),(3,22),(4,24),(4,28)],y)|poly([(14,29),(14,33),(12,34)],y)|poly([(5,36),(4,41),(6,48)],y)|poly([(5,48),(5,88),(4,97),(2,103),(1,107)],y)
        s|=place(np.ones((6,3),bool),35,y+28)|place(np.ones((6,3),bool),62,y+28); s&=~hole
        s[y+28]&=(xx[0]>=35)&(xx[0]<65); fuller=(np.abs(xx-49.5)<1)&(yy>y+38)&(yy<y+84); s&=~fuller
        a[grow(s|hole|fuller,3)]=bg; a[s]=ink
    a[grow(txt,3)]=bg; a[txt]=ink; size(140); return a
def tarot_warot(icon=True):
    size(TALL); a=back_warot(); d,m_,l,hi=map(hx,('#3b0f6b','#7422c4','#a24cf0','#dcb0ff')); shade=hx('#1c0a30'); T=word('Tarot'); txt=place(T,(W-T.shape[1])//2,(H-T.shape[0])//2-(2 if icon else 0))
    if icon:
        y=27; pom=poly([(1,0),(5,5),(5,7),(3,11)],y); grip=poly([(3,11),(3,24)],y); gd=poly([(4,22),(9,25),(15,26),(15,31),(8,31),(4,34)],y); bl=poly([(5,34),(6,92),(6,94),(1,108)],y)
        for sx in(-1,1): gd|=(np.abs(xx-49.5-sx*15)+np.abs(yy-(y+28))<5)
        s=pom|grip|gd|bl; g1,g2=grow(s,3),grow(s,6); a[g2&((xx+yy)%2==0)]=d; a[g1]=d; a[s]=m_
        lit=s&(xx<49); a[lit]=l; a[bl&(xx>=48)&(xx<52)]=m_; a[bl&(xx<46)]=l; a[bl&(xx>=46)&(xx<48)]=hi; a[bl&(xx>=52)]=hx('#5a16a0')
        tip=bl&(yy>=y+92); a[tip&(xx<50)]=hi; a[tip&(xx>=50)]=m_
        for q in(15,19,23): a[y+q-1,47:53]=m_; a[y+q-1,51:53]=d
        a[pom&(xx<50)&(yy<y+6)]=hi; a[(np.abs(xx-49.5)+np.abs(yy-(y+28))<4)]=hi; a[(np.abs(xx-49.5)+np.abs(yy-(y+28))<4)&(xx>=50)]=l
        a[grow(txt,4)]=shade; a[txt]=hi
    else:
        a[grow(txt,6)&((xx+yy)%2==0)]=d; a[grow(txt,3)]=d; a[txt]=hx('#dcb0ff')
    size(140); return a
# Warot's playing cards: the stone back with a sword in the player's colour. Glow, sword, light side, shine, dark side
SW={'blue':('#0f2a6b','#2356c4','#4c86f0','#b9d6ff','#173f96'),'red':('#5e0c14','#b81f28','#ee4038','#ffc0b0','#8c1520'),'yellow':('#6b3c04','#c47d12','#f2b632','#fff0b8','#935a0a'),'green':('#0d4a1c','#2b8a34','#5cc43c','#d2ffb0','#1d6828'),'purple':('#3b0f6b','#7422c4','#a24cf0','#dcb0ff','#5a16a0'),'gray':('#3c3f4a','#7e828e','#b8bbc6','#ffffff','#5c606c')}
def back_sword(c):
    size(140); a=back_warot(); d,m_,l,hi,dk=map(hx,SW[c]); y=15; k=1.0
    pom=poly([(1,0),(5,5),(5,7),(3,11)],y); grip=poly([(3,11),(3,24)],y); gd=poly([(4,22),(9,25),(16,26),(16,31),(8,31),(4,34)],y); bl=poly([(5,34),(6,93),(6,95),(1,110)],y)
    for sx in(-1,1): gd|=(np.abs(xx-49.5-sx*16)+np.abs(yy-(y+28))<5)
    s=pom|grip|gd|bl; g1,g2=grow(s,3),grow(s,6); a[g2&((xx+yy)%2==0)]=d; a[g1]=d; a[s]=m_; lit=s&(xx<49); a[lit]=l; a[bl&(xx>=48)&(xx<52)]=m_; a[bl&(xx<46)]=l; a[bl&(xx>=46)&(xx<48)]=hi; a[bl&(xx>=52)]=dk
    tip=bl&(yy>=y+94); a[tip&(xx<50)]=hi; a[tip&(xx>=50)]=m_
    for q in(15,19,23): a[y+q-1,47:53]=m_; a[y+q-1,51:53]=d
    a[pom&(xx<50)&(yy<y+6)]=hi; a[(np.abs(xx-49.5)+np.abs(yy-(y+28))<4)]=hi; a[(np.abs(xx-49.5)+np.abs(yy-(y+28))<4)&(xx>=50)]=l
    return a
def save(a,p,k=8):
    h=a.shape[0]; j,i=np.mgrid[0:h,0:W]; x=np.minimum(i,W-1-i); y=np.minimum(j,h-1-j); m=~((x+y<3)|((x==0)&(y<4))|((y==0)&(x<4)))
    im=Image.fromarray(np.dstack([a,m.astype(np.uint8)*255])).resize((W*k,h*k),0); im.quantize(16,method=Image.Quantize.FASTOCTREE).save(p)
if __name__=='__main__':
    OUT=os.path.join(ROOT,'public/art/playing/pixel/'); shutil.rmtree(OUT,ignore_errors=True)
    for g,cm in COL.items():
        os.makedirs(OUT+g)
        for s,col in cm.items():
            for r in 'A 2 3 4 5 6 7 8 9 10 J Q K'.split(): save(card(r,s,col,g),f'{OUT}{g}/{s}-{r}.png')
        save(joker(RED),f'{OUT}{g}/joker-1.png'); save(joker(BLACK),f'{OUT}{g}/joker-2.png')
        save({'taroker':back_taroker,'warot':back_warot}[g](),f'{OUT}{g}/back.png')
        if g=='warot': [save(back_sword(c),f'{OUT}{g}/back-{c}.png') for c in SW]
        [save((tarot_taroker if g=='taroker' else tarot_warot)(False),f'{OUT}{g}/{n}.png') for n in('tarot-back','tarot-back-plain')]      # only the word
    os.makedirs(OUT+'icons')
    for n,m in ICON.items():      # white icons with see-through backgrounds, to colour as CSS masks
        t=np.kron(m,np.ones((16,16),bool)); Image.fromarray(np.dstack([np.full(t.shape+(3,),255,np.uint8),t.astype(np.uint8)*255])).save(f'{OUT}icons/{n}.png')
