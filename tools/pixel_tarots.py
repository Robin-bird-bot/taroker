"""Pixel art versions of the tarot pictures, 100 pixels wide like the playing cards.

  pip install numpy opencv-python pillow
  python tools/pixel_tarots.py

Each card starts from the real picture, reduced to the pixel grid in its own flat colours by base().
Numerals, faces and small details are lost in that step, so they are redrawn by hand, pixel by pixel:
magician() and moon() for those two, and the FIX table for the rest. To touch up a card, add to its
entry in FIX: (colour number, "row:column,column-column;row:column").
"""
import numpy as np, cv2, json, os
from PIL import Image
K=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'')
M={m['number']:m for m in json.load(open(K+'src/data/majors.json'))}
def load(n):
    m=M[n];v=m['view'];a=np.asarray(Image.open(K+'public'+m['art']).convert('RGB')).astype(np.int32); return a[v['y']:v['y']+v['h'],v['x']:v['x']+v['w']]
def palette(a,mn=.002,sep=40):
    q=(a//6*6+3).reshape(-1,3); u,c=np.unique(q,axis=0,return_counts=True); o=np.argsort(-c); P=[]
    for i in o:
        if c[i]<mn*len(q) or len(P)>=12: break
        near=np.abs(a.reshape(-1,3)-u[i]).max(1)<8; col=np.median(a.reshape(-1,3)[near],0)
        if all(np.abs(col-p).sum()>sep for p in P): P.append(col)
    return np.array(P)
def reduce(n,GW,line=1.35,drop=()):
    a=load(n);P=palette(a); H0,W0=a.shape[:2]; GH=round(GW*H0/W0)
    d=np.abs(a[:,:,None]-P[None,None]).sum(3); idx=d.argmin(2); conf=(d.min(2)<36).astype(np.float32)*.9+.1
    lum=P@[.3,.59,.11]; w=np.where(lum<45,line,1.0)
    vote=np.stack([cv2.resize(((idx==i)*conf).astype(np.float32),(GW,GH),interpolation=cv2.INTER_AREA)*w[i] for i in range(len(P))],2)
    g=vote.argmax(2); return g,P,vote
def tidy(g,vote,keep=.75,rounds=2):
    for _ in range(rounds):
        p=np.pad(g,1,mode='edge'); nb=np.stack([p[1+dy:1+dy+g.shape[0],1+dx:1+dx+g.shape[1]] for dy in(-1,0,1) for dx in(-1,0,1) if dy or dx],2)
        same=(nb==g[...,None]).sum(2); lone=same==0; two=(same==1)
        out=g.copy()
        for y,x in zip(*np.where(lone)):
            v=vote[y,x]; 
            if v[g[y,x]]/max(v.sum(),1e-6)<keep: u,c=np.unique(nb[y,x],return_counts=True); out[y,x]=u[c.argmax()]
        g=out
    return g
def img(g,P): return P[g].astype(np.uint8)
def base(n): g,P,v=reduce(n,100); return tidy(g,v),P
def put(g,pts,c,only=None):
    for x,y in pts:
        if 0<=y<g.shape[0] and 0<=x<g.shape[1] and (only is None or g[y,x] in only): g[y,x]=c
def line(g,pts,c,only=None):
    b=np.zeros(g.shape,np.uint8)
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]): cv2.line(b,(round(x0),round(y0)),(round(x1),round(y1)),1,1)
    m=b>0
    if only is not None: m&=np.isin(g,only)
    g[m]=c
def patch(g,x0,y0,rows,key):
    for j,r in enumerate(rows):
        for i,ch in enumerate(r):
            if ch!='.': g[y0+j,x0+i]=key[ch]
def rect(g,x0,y0,x1,y1,c,only=None):
    s=g[y0:y1+1,x0:x1+1]; s[...]=c if only is None else np.where(np.isin(s,only),c,s)
def small(g,c,to,limit,region=None):
    n,l,st,_=cv2.connectedComponentsWithStats((g==c).astype(np.uint8),connectivity=8)
    for i in range(1,n):
        if st[i,4]<=limit:
            m=l==i
            if region is None or region[m].all(): g[m]=to
def magician():
    g,P=base(1); k,r,p,m,c=range(5); K_=dict(k=k,r=r,p=p,m=m,c=c)
    # face
    rect(g,35,47,46,57,m,[k,r]); put(g,[(28,50),(27,50)],m); rect(g,28,49,34,53,m,[k,r])
    for y,a_,b_ in((46,30,32),(47,29,34),(48,30,33)): rect(g,a_,y,b_,y,c)
    for y,a_,b_ in((43,42,43),(44,41,43),(45,40,43),(46,40,42)): rect(g,a_,y,b_,y,c)
    put(g,[(34,46),(29,48),(28,47),(28,48),(39,45),(40,44),(41,43),(40,43),(39,44)],k); g[48,34]=m; g[46,43]=m; put(g,[(44,43),(44,44),(44,45)],m)
    put(g,[(32,46),(32,47),(32,48),(42,44),(42,45),(42,46)],k)
    put(g,[(38,47),(38,48),(39,49),(39,50),(39,51),(38,52),(37,52),(36,51)],k)
    put(g,[(33,53),(34,54),(35,55),(36,55),(37,55),(38,55),(39,55),(40,55),(41,54),(42,53)],k)
    put(g,[(x,y) for x in(30,31) for y in(50,51)]+[(x,y) for x in(43,44) for y in(48,49)],r)
    rect(g,45,40,49,45,m,[k]); put(g,[(46,y) for y in range(43,51)]+[(45,51),(45,52),(44,53),(44,54),(43,55),(42,56),(41,57)],k,[m])
    put(g,[(46,42),(47,41),(48,41),(49,42),(48,43)],k)
    # hat folds
    line(g,[(33,14),(38,21),(43,30)],k,[r]); line(g,[(22,36),(23,39),(30,40),(38,37),(44,33)],k,[r]); line(g,[(48,36),(53,34),(56,31)],k,[r]); line(g,[(20,12),(23,19)],k,[r])
    # raised hand and wand
    rect(g,67,25,77,30,m); put(g,[(67,25),(77,25),(67,24),(68,24)],k); rect(g,69,24,75,24,m); rect(g,70,31,72,35,k)
    for x in(70,72,74): put(g,[(x,y) for y in range(26,29)],k)
    put(g,[(x,30) for x in range(70,76)]+[(76,29),(77,28),(76,26),(76,27)],k); rect(g,67,31,69,35,m); put(g,[(67,34),(67,35),(68,36)],k); put(g,[(68,31),(67,31)],k)
    for y in range(31,53):
        x=round(70.5-(y-30)*.24); put(g,[(x,y),(x-1,y)],c)
        if y>37 and y%4==1: put(g,[(x,y),(x-1,y)],k)
    put(g,[(74,32),(75,32),(76,32),(74,33),(76,33)],k)
    # cloak folds and shirt
    line(g,[(41,62),(44,70)],k,[c]); line(g,[(34,62),(35,72)],k,[r])
    # lower hand
    line(g,[(23,66),(25,70)],k,[m]); line(g,[(26,69),(30,68)],k,[m]); line(g,[(26,72),(30,71)],k,[m])
    # goblet skull
    patch(g,31,104,["ccckkkcc","cckkkkkc","cckckckc","cckkkkkc","ccckckcc"],K_); put(g,[(40,103),(39,105)],k); put(g,[(29,107)],k)
    # pentagram
    yy,xx=np.mgrid[0:g.shape[0],0:100]; d=np.hypot(xx-53,yy-117); d2=np.hypot(xx-53,yy-118.2); g[(d2<8.8)&(d2>6)]=k; g[d<8.6]=p; 
    V=[(53+7.4*np.sin(2*np.pi*i/5),117-7.4*np.cos(2*np.pi*i/5)) for i in range(5)]
    for i in range(5): line(g,[(V[i][0],V[i][1]+1),(V[(i+2)%5][0],V[(i+2)%5][1]+1)],k,[p])
    for i in range(5): line(g,[V[i],V[(i+2)%5]],c)
    g[(d<8.6)&(d>=7.1)]=c
    # branch and sword
    for y in range(127,136):
        for x in range(31,68):
            if g[y,x]==p and g[y-1,x]==c: g[y,x]=k+90
    for y in range(90,113):
        for x in range(42,68):
            if g[y,x]==p and (g[y-1,x]==c) and g[y,x+1] in(c,p) and g[y-1,x+1] in(c,r): g[y,x]=k+90
    g[g==k+90]=k
    # numeral
    rect(g,43,10,56,23,p); patch(g,47,13,["kkkkkk","..kk..","..kk..","..kk..","..kk..","..kk..","..kk..","kkkkkk"],K_)
    return g,P
def moon():
    g,P=base(18); k,b,c,gr,o=range(5); K_=dict(k=k,b=b,c=c,g=gr,o=o); yy,xx=np.mgrid[0:g.shape[0],0:100]; d=np.hypot(xx-49.5,yy-45.5)
    # rays: clear the noise, redraw short clean strokes
    small(g,k,c,14,(d>19)&(d<36)&(yy<78))
    for i in range(26):
        t=2*np.pi*(i+.5)/26; L=26 if i%2 else 23.5
        line(g,[(49.5+19*np.cos(t),45.5+19*np.sin(t)),(49.5+L*np.cos(t),45.5+L*np.sin(t))],k,[c])
    # face
    rect(g,53,43,65,53,o,[k]); g[(d>=17.6)&(d<19.2)]=k; put(g,[(42,47),(43,47),(44,47)],o); put(g,[(54,38),(53,39)],k)
    put(g,[(54,38),(53,39),(55,45),(56,46),(57,47),(58,48),(59,48),(60,49),(61,49),(62,49),(63,48),(56,48),(58,50),(61,51),(64,50)],k)
    put(g,[(52,46),(53,47),(52,48),(55,51),(58,53)],k); put(g,[(49,55),(50,54),(51,54),(52,54),(53,54),(54,55)],k)
    put(g,[(x,34) for x in range(55,60)]+[(x,36) for x in range(54,59)],c,[o]); pass
    # stars
    S=[(97,35),(219,20),(347,26),(474,15),(215,73),(454,75),(505,55),(87,106),(185,125),(511,117),(489,196),(497,256),(90,306),(150,363),(488,409),(126,460),(260,470)]
    for i,(x,y) in enumerate(S):
        x,y=round(x/6),round(y/6); put(g,[(x,y)],o,[k,gr])
        if i%3==0: put(g,[(x-1,y),(x+1,y),(x,y-1),(x,y+1)],o,[k])
    for x,y in [(153,13),(291,15),(418,34),(155,68),(390,91),(561,32),(124,221),(106,350),(479,344),(396,446),(190,451),(88,413)]: put(g,[(round(x/6),round(y/6))],c,[k,gr])
    # white wolf
    rect(g,34,84,39,91,c,[k,o]); put(g,[(36,85),(37,85),(35,86)],k); put(g,[(38,87),(37,88),(38,88),(37,89)],o); put(g,[(39,86),(39,87),(39,88),(38,89),(38,90),(37,90),(36,89),(36,88),(37,87),(35,88),(35,90),(38,86)],k); g[88,38]=k
    line(g,[(26,115),(25,109),(30,104),(36,106)],k,[c]); line(g,[(39,95),(38,106)],k,[c])
    put(g,[(24,98),(28,94),(31,97),(27,101),(33,101),(23,104),(35,98),(21,109),(30,109),(34,111),(29,113),(22,113),(36,102),(30,89),(13,100),(12,106)],o,[c])
    # grey wolf
    rect(g,57,81,68,90,gr,[k,o]); put(g,[(59,82),(59,83),(60,83),(60,84),(60,85),(61,85)],o); put(g,[(58,81),(58,82),(58,83),(59,84),(59,85),(60,86),(61,86),(62,86),(62,85),(61,84),(61,83),(60,82),(59,81),(62,83),(61,81),(57,84),(58,86)],k); g[84,60]=k
    put(g,[(64,88),(64,87),(65,85),(65,86),(66,84),(67,84),(67,85),(68,86),(68,87),(68,88)],k); put(g,[(58,92),(59,93),(60,92),(61,91),(62,92),(63,93),(64,92),(65,91)],k,[gr])
    line(g,[(67,115),(66,108),(71,103),(78,104)],k,[gr]); line(g,[(62,96),(64,101),(62,107)],k,[gr]); put(g,[(70,94),(74,97),(68,99),(79,100),(82,106),(75,110),(84,111),(72,106),(71,90),(66,95),(80,113)],b,[gr])
    # lobster
    m=(xx>=38)&(xx<=61)&(yy>=119)&(yy<=149); g[m]=b; g[(((xx-49.5)/12.2)**2+((yy-138.5)/11)**2<1)&(yy<149)]=gr
    L=["..........c.","...ooo....c.","..ocoo....c.",".occo.oo..c.",".oco..oo..c.",".ooo.ooo..c.",".ooooooo..c.","..oooooo..c.","..ooooo...c.","...kk...ck.c","...oo...cc.o","...oo....ooo","...ook..oooo","....ooo.oooo",".....ookkkkk","......oooook",
       ".oko.kooooko","....okooookk",".......kkooo",".oko..okkkkk","....okoooooo",".......kkkkk","..oko.okoooo",".....okooooo",".......kkkkk","...oko..oooo","......okoooo","........kkkk",".....okookoo","....okookooo",".......koooo"]
    for j,r in enumerate(L): patch(g,38,118+j,[r+r[::-1]],K_)
    put(g,[(52,134),(52,135),(52,138),(52,140),(52,141),(52,143),(51,144),(52,131),(51,130)],c,[o]); pass
    # numeral
    rect(g,41,10,57,23,b); patch(g,43,13,["o.o.o.o.o.o.o"]*2+[".o..o.o.o.o.o"]*1+[".o..o.o.o.o.o",".o..o.o.o.o.o","o.o..o..o.o.o","o.o..o..o.o.o"],K_)
    return g,P
def reduce2(n,GW=100,thin=1.9,line=1.35):
    a=load(n);P=palette(a); H0,W0=a.shape[:2]; GH=150 if n not in(15,19) else round(GW*H0/W0)
    d=np.abs(a[:,:,None]-P[None,None]).sum(3); idx=d.argmin(2); conf=(d.min(2)<36).astype(np.float32)*.9+.1; lum=P@[.3,.59,.11]
    ker=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)); V=[]
    for i in range(len(P)):
        m=(idx==i).astype(np.uint8); op=cv2.morphologyEx(m,cv2.MORPH_OPEN,ker); t=(m>0)&(op==0)
        w=np.where(t,thin if lum[i]<110 else 1.25,1.0)*(line if lum[i]<45 and not thin>1 else 1.0)
        V.append(cv2.resize((m*conf*w).astype(np.float32),(GW,GH),interpolation=cv2.INTER_AREA))
    v=np.stack(V,2); return tidy(v.argmax(2),v,keep=.62),P,v
def pts(s):
    o=[]
    for row in s.replace(' ','').split(';'):
        if not row: continue
        y,xs=row.split(':')
        for t in xs.split(','):
            a,_,b=t.partition('-'); o+=[(x,int(y)) for x in range(int(a),int(b or a)+1)]
    return o
# numeral, box colour, numeral colour
NUM={0:('O',2,0),2:('II',0,1),3:('III',0,4),4:('IV',2,1),5:('V',0,3),6:('VI',4,1),7:('VII',1,2),8:('VIII',3,0),9:('IX',3,1),10:('X',1,3),11:('XI',1,0),12:('XII',0,4),13:('XIII',2,1),14:('XIV',4,1),15:('XV',0,2),16:('XVI',None,None),17:('XVII',1,0),19:('XIX',1,2),20:('XX',3,0),21:('XXI',3,2)}
WIDE={'X':["#...#","#...#",".#.#.","..#..",".#.#.","#...#","#...#"],'V':["#...#","#...#","#...#",".#.#.",".#.#.","..#..","..#.."],'I':["#"]*7,'O':[".###.","#...#","#...#","#...#","#...#","#...#",".###."]}
SLIM={**WIDE,'X':["#.#","#.#",".#.",".#.",".#.","#.#","#.#"],'V':["#.#","#.#","#.#","#.#","#.#",".#.",".#."]}
def numeral(g,n,box,ink):
    t=NUM[n][0]; S=WIDE; w=sum(len(S[c][0])+1 for c in t)-1
    if w>11: S=SLIM; w=sum(len(S[c][0])+1 for c in t)-1
    r=g[12:22,43:57]; r[r==ink]=box; x=50-(w+1)//2
    for c in t:
        for j,row in enumerate(S[c]):
            for i,ch in enumerate(row):
                if ch=='#': g[13+j,x+i]=ink
        x+=len(S[c][0])+1
# redraws: ('clear',x0,y0,x1,y1,to,[colours to clear]) or (colour,"y:x,x-x;y:x")
FIX={
0:[('clear',42,43,53,52,4,[0,2,3]),(3,"41:48,49;42:50;43:51;44:46;45:47,48;47:42-46;48:41,47;49:41,47;50:42-46;50:53;51:52;52:53;54:50;53:51"),(0,"48:42,44,46;49:42,44,46"),(4,"48:43,45;49:43,45"),(0,"48:42-46;49:42-46"),(3,"48:44;49:44"),(2,"48:50,51;49:50,51"),(3,"109:70-73;110:69,74;111:68,75;112:69,74;113:70-73;115:59-61;116:60;118:62-67;119:68;106:76;105:77;107:75,79;108:80"),(2,"110:70-73;111:69-74;112:70-73"),(3,"110:72;111:72;112:72"),(1,"103:78-84;104:85-90;105:91-96;119:58,59;120:60-62;104:76,77")],
2:[('clear',45,41,55,53,1,[0,2,3]),(3,"41:44,45,55,56;42:44,56;43:46-48,52-54;45:45-48,52-55;46:47,53;46:50;47:50;48:50,51;50:49-51;52:46,54;53:47-53"),(2,"44:46,47,53,54;48:46,47,53,54;49:46,47,53,54")],
3:[('clear',28,34,36,46,2,[1]),(1,"35:32,33;36:30,31;38:31-34;39:30,31,33;40:35;43:34,35")],
4:[(4,"25:70-74;26:68-78;27:67-80;28:67-81;29:67-82;30:67-82;31:67-83;32:67-83;33:67-83;34:68-83;35:71-83;36:75-83;37:78-82"),(1,"30:67-70;31:71-74;32:75-78;33:79-82;27:69;28:69,70;29:70;27:73;28:72,73;29:73,74;30:74;27:78;28:77;29:77,78;30:78;31:79;33:68;34:73;35:78;36:82"),(3,"36:68,69;37:69-72;38:73;39:67;40:67;41:68,69"),(2,"39:68,69;40:68-70"),(1,"42:67;43:68")],
5:[('clear',43,51,57,61,1,[0,2,3]),(0,"52:45-48,52-55;54:45-47,53-55;60:46-49,51-54"),(2,"53:45-48,52-55;54:47,53;54:50;55:50;56:50;57:50;58:49,50;59:46-49,51-54;60:48,52;61:46-54;60:50"),(3,"57:45,46,54,55;58:45,46,54,55")],
6:[('clear',45,35,56,46,2,[3]),(3,"37:47-49,53-55;39:47-49,53-55;40:46,56;40:51;41:51;42:51;43:50,51;45:48;46:49-52;45:53;41:46,47;42:46,47;41:55;42:55;39:44;40:44;41:44;43:45;44:46"),
   ('clear',20,74,25,80,2,[0,1,3]),(0,"74:20-25;75:21-23;77:22,23;79:25;76:19;77:19;78:19"),(1,"77:24"),(3,"78:21,22;79:21,22"),
   ('clear',75,74,83,81,2,[0,1,3]),(0,"74:76-83;75:77,78;76:79,80;77:79;77:82;78:83;79:82;80:75,76"),(1,"77:78"),(3,"78:79,80;79:79,80"),(2,"77:73,74;76:74")],
7:[('clear',51,32,57,40,3,[0,1,2]),(1,"33:51,52;32:54,55;35:51;35:55;35:53;36:53;37:52,54-56;39:51-55"),(0,"34:51,54,55;38:51-55"),(1,"38:53"),(2,"36:56,57"),
   ('clear',11,86,26,103,1,[0,2,3]),(0,"86:16-20;87:15;88:17-21;89:16-22;90:17-20;89:27,28;90:26,29;91:29;92:27,29;93:28;94:27;91:13;92:13;93:13;94:12;95:12-15;96:17-21;97:15,16,22;98:14,22;99:14,21;100:15-20;102:14-18"),(1,"88:19;89:19"),(0,"98:16,18,20;99:17,19"),(2,"90:23,24;91:22-25;92:22-25;93:23,24"),
   ('clear',66,82,86,99,0,[1,2]),(1,"80:74-77;81:75-79;82:77-81;83:79-82;83:73,74;84:72,75,76;85:72,77,78;86:73,77,78;87:74-79;84:83;85:83;86:84;87:84;88:79,84;89:79,84;90:80-83;84:86;85:85;86:85,86;91:75-79;92:73-85;93:73-86;94:73-86;95:73-85;96:75-83;99:70-72;100:73-79;101:79-84;83:64,65;84:63,66;85:66;86:65;87:66;88:67"),(0,"92:75,76,78,79,81,82,84;95:75,76,78,79,81,82"),(2,"84:69,70;85:68-71;86:68-71;87:68-71;88:69,70")],
8:[('clear',47,50,58,60,0,[3]),(3,"51:54-57;52:52,53;54:54-57;55:53;58:55,56;53:46,47;54:48;55:47;60:49,50"),
   ('clear',34,77,50,87,1,[3]),(3,"80:41-49;81:40;"+';'.join(f"{y}:46" for y in range(77,86))+";79:37,39;80:37,39;86:41;88:38;87:43"),],
9:[(1,"56:57-60;57:55,56,61,62;58:54,58,59,63;59:55,56,61,62;60:57-60;69:45-51;70:46-49"),(0,"68:44-53;69:50,51;70:51,52;71:46-50;72:51-53")],
10:[('clear',43,35,51,39,4,[1,2,3]),(3,"34:44-50;36:48;37:48;38:42-44"),(2,"35:46-49;36:45-47,49;37:46,47,49"),(3,"35:48"),(1,"38:50,51;39:50,51")],
11:[('clear',38,56,46,69,1,[0,2,3]),(0,"57:43-45;58:41-43;60:40-43;61:38-41;62:38;64:38;65:39;67:40-42;69:43,44"),(2,"62:44,45;63:43-46;64:44,45")],
12:[('clear',46,111,53,122,4,[1,2]),(1,"113:49-51;114:48,52;115:52;116:51;117:51;118:50,51;119:45-48;118:46;120:52-55;119:54;122:46-48;123:52-54"),(2,"116:45,46;117:45,46;116:54,55;117:54,55")],
13:[(2,"40:50;41:49,51;43:48,50,52;44:48,50,52"),(4,"40:46;41:46;40:54;41:54;46:46-58;47:52;48:52;49:51;50:50;47:59;48:61;49:63;50:66")],
14:[('clear',41,40,50,50,2,[0,1,3]),(3,"39:44-47;40:47,48;41:45-48;42:46;41:41,42;42:42;43:41;44:40;45:40,41;47:43-46;46:47;40:52;41:51;42:51;43:52;48:42;49:43;50:44-46;49:47,48;48:48"),(0,"42:45,47"),(1,"43:48,49;44:48,49;36:43;37:43;38:43;36:46;37:46;36:49;37:49;38:49")],
15:[(2,"54:45-57;55:46-56;56:47-55"),(1,"54:47,50,53,56;55:47,50,53,56;56:50,53;57:47-55"),(4,"45:42,43;46:42-45;45:53-55;46:52-55"),(1,"46:44;46:53;44:52-56;44:41-43;115:21;118:21,22;115:36;118:36,37")],
17:[(4,"56:48-52;58:51;61:45;62:45;63:46;63:52,53;44:51"),(0,"57:49-52;58:49,50"),(2,"44:50,52")],
19:[],
20:[(0,"34:45-48,52-55;35:46,47,53,54;37:45-48,52-55;38:44,49,51,56;37:50;38:50;39:50;39:42,57;40:42,57;41:43,56;42:44,55;43:46,53")],
21:[('clear',45,44,54,52,2,[0,1,4]),(0,"44:50-53;45:45,46;46:45-47,50-53;47:46,51;47:49;48:48;49:47,48;51:48-51;50:52"),(1,"49:45,53;50:45,53")],
16:[]}
def fill_edges(g,n):
    """square off the old rounded corners, and run the Devil and the Sun out to the card's edge"""
    if n in(15,19):
        L,R=(3,96) if n==15 else (4,96); m=0 if n==15 else 1; q=g.copy(); T=2 if n==19 else 0
        for y in range(g.shape[0]):
            for x in range(L): 
                if q[y,x]==m: g[y,x]=q[y,2*L-x]
            for x in range(R,100):
                if q[y,x]==m: g[y,x]=q[y,2*R-x-1]
        if n==15:
            bad=[y for y in range(g.shape[0]) if (y<4 or y>g.shape[0]-7) and (q[y,8:92]==0).mean()>.6]; g=np.delete(g,bad,0)
        if T: g=np.vstack([g[2*T-1:T-1:-1],g[T:]])
        k=150-g.shape[0]; a=k//2; b=k-a; g=np.vstack([g[a:0:-1],g,g[-2:-b-2:-1]]) if n==15 else np.vstack([g,g[-2:-k-2:-1]])
    H=g.shape[0]
    for cy,sy in((0,1),(H-1,-1)):
        for cx,sx in((0,1),(99,-1)):
            for i in range(6):
                for j in range(6-i):
                    if i+j<5: g[cy+sy*i,cx+sx*j]=g[cy+sy*(5-j),cx+sx*(5-i)]
    return g
def finish(n):
    g,P,_=reduce2(n); g=g.copy()
    if n==16:
        near=lambda c:int(np.abs(P-np.array(c)).sum(1).argmin()); bx,ink=near((254,0,64)),near((254,200,0))
    else: bx,ink=NUM[n][1:]
    for f in FIX[n]:
        if f[0]=='clear': rect(g,*f[1:6],f[6])
        else: put(g,pts(f[1]),f[0])
    if n==5: rect(g,44,11,56,22,0,[3,1]); 
    if n==15: rect(g,42,9,57,23,1); rect(g,43,10,56,22,0)
    numeral(g,n,bx,ink)
    if n==5:
        for x in range(43,58): g[10,x]=g[23,x]=3
        for y in range(10,24): g[y,43]=g[y,57]=3
    return fill_edges(g,n),P
DRAW={1:magician,18:moon}      # drawn first, each with its own function; the rest use FIX
if __name__=='__main__':
    out=K+'public/art/majors-pixel/'; os.makedirs(out,exist_ok=True)
    for n in range(22):
        if n in DRAW: g,P=DRAW[n](); g=fill_edges(g,n)
        else: g,P=finish(n)
        im=Image.fromarray(img(g,P)); im.resize((800,1200),0).quantize(16,method=Image.Quantize.FASTOCTREE).save(out+f"{n:02d}-{M[n]['id']}.png")
