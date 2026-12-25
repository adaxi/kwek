"""Draws the Garden house reference images (garden-scene.png, garden-cast.png). Needs Pillow.

Concept art only: not part of the application."""
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
def sh(c,f): return tuple(max(0,min(255,int(v*f))) for v in c)
def mix(a,b,t): return tuple(int(a[i]*(1-t)+b[i]*t) for i in range(3))
def R(d,x,y,w,h,f): d.rectangle([x,y,x+w-1,y+h-1],fill=f)
def RR(d,x,y,w,h,r,f): d.rounded_rectangle([x,y,x+w-1,y+h-1],r,fill=f)
def E(d,x,y,rx,ry,f): d.ellipse([x-rx,y-ry,x+rx,y+ry],fill=f)
def ob(im,x,y,w,h,fn,line=(52,40,58),shadow=True,sy=0):
    "draw fn on a layer, add a 1px outline and floor shadow, paste with its bottom-left at x,y"
    L=Image.new('RGBA',(w+4,h+4),(0,0,0,0)); d=ImageDraw.Draw(L); fn(d)
    a=L.split()[3]; o=Image.new('RGBA',L.size,(0,0,0,0)); P=a.load(); Q=o.load()
    for i in range(L.width):
        for j in range(L.height):
            if P[i,j]==0 and any(0<=i+q<L.width and 0<=j+r<L.height and P[i+q,j+r] for q,r in((1,0),(-1,0),(0,1),(0,-1))): Q[i,j]=line+(255,)
    if shadow:
        S=Image.new('RGBA',im.size,(0,0,0,0)); ImageDraw.Draw(S).ellipse([x+1,y-3+sy,x+w+1,y+3+sy],fill=(30,20,50,60)); im.paste(Image.alpha_composite(im.convert('RGBA'),S).convert('RGB'))
    im.paste(o,(x-2,y-h-2),o); im.paste(L,(x-2,y-h-2),L)
# ---- people ----  skin, hair colour, hair style, top, trousers
C=[((244,200,168),(92,54,40),'short',(224,90,78),(62,72,110)),((150,98,72),(38,28,36),'afro',(246,190,72),(70,60,84)),
((250,214,186),(226,150,66),'long',(86,168,150),(88,72,110)),((206,150,112),(44,34,48),'bun',(150,112,200),(54,64,96)),
((248,208,180),(196,198,210),'beard',(76,128,200),(84,76,72)),((120,78,60),(52,120,140),'hijab',(224,120,150),(74,64,100)),
((240,190,150),(34,38,60),'cap',(110,180,96),(60,64,84)),((186,128,94),(120,50,46),'tail',(240,238,232),(66,96,140))]
def person(im,x,y,k,face='d',tall=0,line=(52,40,58)):
    sk,hc,st,top,tr=C[k]; hd,hl=sh(hc,.74),mix(hc,(255,255,255),.28); H=27+tall
    def f(d):
        b=H+1; ts=sh(top,.8)
        R(d,7,b-5,3,4,tr); R(d,12,b-5,3,4,sh(tr,.85)); R(d,7,b-1,3,2,(66,50,54)); R(d,12,b-1,3,2,(66,50,54))
        by=b-12-tall; RR(d,6,by,10,8+tall,2,top); R(d,13,by+1,3,6+tall,ts)
        R(d,4,by+1,2,5+tall//2,top); R(d,16,by+1,2,5+tall//2,ts); R(d,4,by+6+tall//2,2,2,sk); R(d,16,by+6+tall//2,2,2,sh(sk,.88))
        hy=by-12; 
        if st=='long': RR(d,3,hy+1,16,16,4,hd)
        if st=='tail' : R(d,17,hy+6,3,9,hd)
        if st=='hijab': RR(d,3,hy,16,16,5,hc)
        RR(d,4,hy+1,14,12,4,sk); R(d,16,hy+5,2,6,sh(sk,.9))
        if face=='u':
            RR(d,3 if st!='cap' else 4,hy-1,16 if st!='cap' else 14,13,5,hc); R(d,5,hy+1,8,2,hl)
            if st=='cap': R(d,4,hy+8,14,3,(60,46,50))
        else:
            o={'d':0,'l':-2,'r':2}[face]
            for q in(8,13): R(d,q+o,hy+7,1,3,(48,36,52)); d.point((q+o,hy+7),fill=(48,36,52))
            d.point((6+o if o>=0 else 5,hy+10),fill=(238,140,130)); d.point((15+o if o<=0 else 16,hy+10),fill=(238,140,130)); 
            d.line([10+o,hy+11,11+o,hy+11],fill=sh(sk,.72))
            if st=='afro': E(d,10.5,hy+1,10,5,hc); R(d,2,hy+2,3,7,hc); R(d,17,hy+2,3,7,hd); R(d,6,hy-2,6,2,hl)
            elif st=='hijab':
                d.arc([3,hy-1,18,hy+15],150,390,fill=hc,width=3); RR(d,4,hy-1,14,5,3,hc); RR(d,5,hy+12,12,4,2,hc); R(d,7,hy,6,1,hl)
            elif st=='cap': RR(d,4,hy-2,14,7,4,(228,92,84)); R(d,3+o,hy+4,16,2,(178,62,66)); R(d,7,hy-1,5,1,(250,150,136)); R(d,4,hy+6,1,3,hc); R(d,17,hy+6,1,3,hc)
            else:
                RR(d,3,hy-1,16,6,4,hc); R(d,3,hy+3,3,5,hc); R(d,16,hy+3,3,5,hd); R(d,6,hy+4,4+o,2,hc); R(d,13,hy+4,3,1,hc); R(d,6,hy,7,1,hl)
                if st=='long': R(d,3,hy+5,2,10,hc); R(d,17,hy+5,2,10,hd)
        if st=='bun': E(d,10.5,hy-3,4,3,hc); R(d,9,hy-5,3,1,hl)
        if st=='beard' and face!='u': RR(d,5,hy+10,12,4,2,hc); R(d,9,hy+11,4,1,(170,90,84))
    global _s; L=ob(im,x-10,y+3,20,H+4,f,line,True,-3)
# ---- furniture ----
def scene(v):
    P=dict(
     warm=dict(fl=(222,170,116),fl2=(208,152,100),ln=(188,132,88),wall=(248,232,206),base=(170,112,82),top=(112,74,72),carpet=(110,164,164),carpet2=(98,150,152),rug=(218,104,88),rug2=(246,214,164),wood=(188,120,78),sofa=(84,136,150),chair=(226,132,84),counter=(236,226,208),line=(70,42,52),tall=0),
     bright=dict(fl=(222,230,240),fl2=(210,220,234),ln=(194,206,224),wall=(250,250,252),base=(98,140,210),top=(62,84,140),carpet=(134,168,226),carpet2=(122,156,216),rug=(250,206,92),rug2=(255,236,170),wood=(238,206,158),sofa=(238,108,104),chair=(84,120,200),counter=(250,250,252),line=(44,48,86),tall=3),
     garden=dict(fl=(236,212,172),fl2=(226,198,154),ln=(210,180,136),wall=(238,244,226),base=(130,164,104),top=(92,112,84),carpet=(186,146,186),carpet2=(174,134,176),rug=(240,160,120),rug2=(250,214,180),wood=(196,140,92),sofa=(226,120,120),chair=(110,160,110),counter=(240,236,220),line=(58,50,52),tall=1))[v]
    random.seed(7); W,H=320,208; im=Image.new('RGB',(W,H),P['fl']); d=ImageDraw.Draw(im); ln=P['line']; T=P['tall']
    if v=='bright':
        for i in range(20):
            for j in range(13):
                if (i+j)%2: R(d,i*16,j*16,16,16,P['fl2'])
                d.line([i*16,j*16+15,i*16+15,j*16+15],fill=P['ln']); d.line([i*16+15,j*16,i*16+15,j*16+15],fill=P['ln'])
    else:
        for j in range(26):
            y=j*8; o=(j*37)%48
            for i in range(-1,8): R(d,i*48+o,y,48,8,[P['fl'],P['fl2'],mix(P['fl'],P['fl2'],.5)][(i*5+j*3)%3]); d.line([i*48+o,y,i*48+o,y+7],fill=P['ln'])
            d.line([0,y+7,W,y+7],fill=P['ln'])
    # meeting room carpet
    R(d,208,32,112,84,P['carpet'])
    for i in range(208,320,8):
        for j in range(32,116,8):
            if (i//8+j//8)%2: R(d,i,j,8,8,P['carpet2'])
    d.rectangle([213,39,314,110],outline=mix(P['carpet'],(255,255,255),.4))
    # walls
    def wall(x,y,w,h=26):
        R(d,x,y,w,6,P['top']); R(d,x,y+5,w,1,sh(P['top'],.75)); R(d,x,y+6,w,h-6,P['wall']); R(d,x,y+h-6,w,1,sh(P['wall'],.86)); R(d,x,y+h-5,w,5,P['base']); R(d,x,y+h-1,w,1,sh(P['base'],.7))
        R(d,x,y+h,w,3,sh(P['fl'],.82) if x<200 else sh(P['carpet'],.82))
    wall(0,0,320,34)
    def window(x):
        R(d,x,9,30,17,ln); R(d,x+1,10,28,15,(255,255,255)); R(d,x+2,11,26,13,(150,212,240)); R(d,x+2,19,26,5,(134,196,140)); E(d,x+9,14,4,1,(255,255,255)); E(d,x+20,16,3,1,(240,250,255)); R(d,x+14,10,2,15,(255,255,255)); R(d,x-1,26,32,2,sh(P['wall'],.8))
    window(14); window(112); 
    # shelf on wall
    def books(x,w):
        def f(q):
            R(q,2,2,w,36,P['wood']); 
            for r in range(3):
                R(q,4,5+r*11,w-4,9,sh(P['wood'],.6)); c=4
                while c<w-3:
                    bw=random.choice((2,3)); bh=random.randint(5,8); R(q,c,5+r*11+9-bh,min(bw,w-2-c+1),bh,random.choice([(222,92,84),(84,142,190),(246,196,88),(110,170,120),(240,236,226),(150,108,176)])); c+=bw+random.choice((0,0,1,3))
            R(q,2,2,w,2,mix(P['wood'],(255,255,255),.3))
        ob(im,x,44,w,38,f,ln)
    books(52,24); books(78,24)
    # whiteboard + clock
    R(d,150,9,36,16,ln); R(d,151,10,34,14,(252,252,255)); d.line([154,13,166,13],fill=(224,92,84)); d.line([154,16,172,16],fill=(84,130,200)); d.line([154,19,163,19],fill=(84,130,200)); R(d,174,12,8,8,(250,214,110))
    E(d,196,16,5,5,ln); E(d,196,16,4,4,(255,255,255)); d.line([196,16,196,13],fill=ln); d.line([196,16,198,16],fill=ln)
    # TV
    R(d,242,7,44,20,ln); R(d,243,8,42,17,(56,66,104)); 
    for i,hh in enumerate((4,7,5,10,12)): R(d,249+i*5,22-hh,3,hh,[(110,200,180),(250,200,100)][i%2])
    R(d,274,11,8,2,(230,236,250)); R(d,274,15,6,1,(160,172,210))
    L=[]
    def add(y,f): L.append((y,f))
    def plant(x,y,big=1):
        def f(q):
            w=16; g=(86,164,96); 
            for a,b,r in((9,8,6),(5,12,4),(14,12,4),(9,14,5)): E(q,a,b,r,r,g)
            for a,b in((7,6),(4,11),(12,5),(13,11)): E(q,a,b,2,1,mix(g,(255,255,200),.4))
            E(q,9,17,5,2,sh(g,.7)); RR(q,5,18,9,9,2,(214,116,86)); R(q,5,18,9,2,(238,150,114)); R(q,12,20,2,6,(178,88,72))
        add(y,lambda:ob(im,x,y,16,25,f,ln))
    def desk(x,y,flip=False,c=(120,206,214)):
        def f(q):
            w=40; R(q,3,22,4,8,sh(P['wood'],.7)); R(q,37,22,4,8,sh(P['wood'],.7)); R(q,2,18,w,8,sh(P['wood'],.8)); RR(q,2,10,w,12,2,P['wood']); R(q,3,10,w-2,1,mix(P['wood'],(255,255,255),.35))
            R(q,14,2,17,11,(58,60,84)); R(q,20,13,5,2,(58,60,84)); 
            if flip: R(q,15,3,15,9,(78,82,110)); E(q,22,7,2,2,(130,136,168))
            else:
                R(q,15,3,15,9,c); R(q,16,5,8,1,(255,255,255)); R(q,16,7,11,1,(230,250,250)); R(q,16,9,6,1,(255,255,255)); 
            R(q,15,17,13,3,(238,238,244)); R(q,31,17,3,3,(238,238,244)); R(q,6,12,4,5,(236,104,92)); R(q,35,13,5,5,(252,240,200))
        add(y,lambda:ob(im,x,y,40,28,f,ln))
    def chair(x,y,up=False,c=None):
        c=c or P['chair']
        def f(q):
            R(q,5,14,2,4,(80,72,90)); R(q,11,14,2,4,(80,72,90)); 
            if up: RR(q,3,7,12,8,2,sh(c,.85)); RR(q,3,2,12,8,3,c)
            else: RR(q,3,2,12,6,3,sh(c,.8)); RR(q,3,6,12,9,2,c); R(q,5,7,8,2,mix(c,(255,255,255),.3))
        add(y,lambda:ob(im,x,y,14,16,f,ln))
    # desks, two rows
    for x in(12,56): desk(x,78); chair(x+14,92,True)
    for x in(116,): desk(x,78,c=(250,206,120)); chair(x+14,92,True)
    plant(172,60); plant(300,58)
    # meeting table
    for x,y in((236,66),(272,66)): chair(x,y)
    def tab(q):
        R(q,8,24,4,8,sh(P['wood'],.6)); R(q,58,24,4,8,sh(P['wood'],.6)); RR(q,2,6,66,22,6,sh(P['wood'],.78)); RR(q,2,2,66,22,6,P['wood']); RR(q,4,3,62,2,1,mix(P['wood'],(255,255,255),.35))
        R(q,12,9,10,7,(250,250,252)); R(q,30,11,9,6,(70,76,104)); R(q,31,12,7,4,(130,206,214)); R(q,50,9,9,7,(250,250,252)); E(q,45,10,2,2,(236,104,92))
    add(90,lambda:ob(im,228,90,66,30,tab,ln))
    for x in(236,272): chair(x,104,True)
    # partition
    def part():
        dd=ImageDraw.Draw(im); g=mix((190,226,240),P['wall'],.3)
        R(dd,203,28,6,64,P['top']); R(dd,204,28,2,64,mix(P['top'],(255,255,255),.25)); R(dd,203,92,6,1,ln)
    add(33,part)
    def low():
        dd=ImageDraw.Draw(im)
        for x,w in((203,117),):
            R(dd,x,114,w,5,P['top']); R(dd,x,118,w,1,sh(P['top'],.75)); R(dd,x,119,w,14,P['wall']); R(dd,x,129,w,4,P['base']); R(dd,x,133,w,2,sh((134,192,104) if v=='garden' else P['fl'],.8))
        for x in(214,250,286): R(dd,x,121,26,6,(168,216,236)); d2=[x+3,126,x+8,121]; dd.line(d2,fill=(255,255,255))
    add(118,low)
    if v=='garden':
        # terrace door line + grass
        g=(134,192,104)
        R(d,0,134,320,74,g)
        for _ in range(150): x,y=random.randint(0,318),random.randint(136,206); d.line([x,y,x,y+1],fill=random.choice([(112,172,92),(158,210,122)]))
        for x in range(0,320,16): 
            pass
        R(d,86,126,40,82,(226,206,168))
        for j in range(128,208,10):
            for i in range(86,126,14): d.rounded_rectangle([i+(j//10%2)*4,j,i+11+(j//10%2)*4 if i<112 else 125,j+8],2,fill=(240,224,190),outline=(204,182,144))
        def fence():
            dd=ImageDraw.Draw(im)
            for a,b in((0,86),(126,203)):
                R(dd,a,114,b-a,5,P['top']); R(dd,a,118,b-a,1,sh(P['top'],.75)); R(dd,a,119,b-a,14,P['wall']); R(dd,a,129,b-a,4,P['base']); R(dd,a,133,b-a,2,sh(g,.75))
                for x in range(a+8,b-20,28): R(dd,x,121,20,6,(168,216,236)); dd.line([x+3,126,x+7,121],fill=(255,255,255))
        add(119,fence)
        for _ in range(26):
            x,y=random.choice([random.randint(4,78),random.randint(134,316)]),random.randint(140,204); c=random.choice([(250,240,250),(250,206,90),(240,130,150)]); R(d,x-1,y,3,1,c); R(d,x,y-1,1,3,c); d.point((x,y),fill=(250,190,70))
        E(d,264,184,38,17,(206,190,150)); E(d,264,183,35,15,(96,176,214)); E(d,264,185,32,12,(112,192,226)); d.line([246,180,256,180],fill=(220,244,250)); d.line([268,188,280,188],fill=(220,244,250)); E(d,278,180,4,2,(92,166,92)); E(d,252,190,3,2,(92,166,92)); d.point((278,179),fill=(250,170,190))
        def tree(x,y):
            def f(q):
                R(q,15,34,7,12,(140,94,66)); R(q,19,34,3,12,(112,72,56))
                for a,b,r in((18,14,12),(10,22,9),(27,22,9),(18,26,11)): E(q,a,b,r,r*.9,(84,156,86))
                for a,b,r in((15,11,7),(9,20,5),(24,18,5)): E(q,a,b,r,r*.8,(116,186,102))
                for a,b in((12,8),(17,11),(8,18),(23,16),(27,24),(15,25)): R(q,a,b,2,1,(160,214,128))
            add(y,lambda:ob(im,x,y,36,46,f,ln))
        tree(8,186); tree(178,204); 
        def bench(q): R(q,4,14,3,6,(90,70,70)); R(q,37,14,3,6,(90,70,70)); RR(q,2,2,40,6,1,P['wood']); R(q,2,9,40,6,sh(P['wood'],.88)); d and q.line([2,5,41,5],fill=sh(P['wood'],.75)); q.line([2,12,41,12],fill=sh(P['wood'],.7))
        add(166,lambda:ob(im,150,166,40,18,bench,ln))
        chat=(150,186); solo=(106,160); 
        spot=(120,176)
        pair=((56,190),(78,190)); 
    else:
        # lounge
        RR(d,212,146,100,54,4,sh(P['rug'],.8)); RR(d,212,145,100,54,4,P['rug']); d.rounded_rectangle([216,149,307,194],3,outline=P['rug2'],width=2)
        for i in range(224,304,12): d.polygon([(i,171),(i+4,167),(i+8,171),(i+4,175)],fill=mix(P['rug'],P['rug2'],.45))
        def sofa(q):
            c=P['sofa']; RR(q,2,2,62,14,4,sh(c,.86)); R(q,4,3,58,2,mix(c,(255,255,255),.3)); RR(q,2,9,9,17,3,c); RR(q,55,9,9,17,3,c); RR(q,11,12,22,10,2,mix(c,(255,255,255),.16)); RR(q,33,12,22,10,2,mix(c,(255,255,255),.16)); R(q,11,21,44,5,sh(c,.74)); RR(q,13,9,9,8,2,(250,214,120))
        add(166,lambda:ob(im,230,166,62,26,sofa,ln))
        def ct(q): R(q,4,12,3,5,sh(P['wood'],.6)); R(q,25,12,3,5,sh(P['wood'],.6)); RR(q,2,5,28,10,3,sh(P['wood'],.78)); RR(q,2,2,28,10,3,P['wood']); E(q,10,6,2,2,(255,255,255)); R(q,17,5,8,4,(110,170,190))
        add(190,lambda:ob(im,246,190,28,15,ct,ln))
        plant(296,162); plant(214,162)
        # kitchen
        def kit(q):
            c=P['counter']; R(q,2,12,72,24,sh(c,.88)); 
            for i in range(4): R(q,4+i*18,19,15,14,c); R(q,16+i*18,24,1,4,(130,120,130))
            R(q,2,10,72,7,P['wood']); R(q,2,10,72,1,mix(P['wood'],(255,255,255),.4))
            RR(q,8,2,13,12,2,(206,78,80)); R(q,11,7,7,5,(60,46,60)); R(q,10,4,3,1,(255,220,160)); 
            for i in(28,34,40): R(q,i,9,4,4,[(255,255,255),(250,206,100),(120,190,200)][(i-28)//6])
            E(q,60,9,7,3,(250,250,252)); E(q,57,7,2,2,(236,104,92)); E(q,62,7,2,2,(250,190,80)); E(q,60,5,2,2,(130,190,100))
        add(150,lambda:ob(im,8,150,72,36,kit,ln)); 
        def fr(q): RR(q,2,2,18,38,2,(232,238,244)); R(q,2,15,18,1,(170,182,196)); R(q,5,7,1,5,(120,130,150)); R(q,5,19,1,9,(120,130,150)); R(q,17,4,3,34,(204,214,226)); R(q,9,6,5,5,(250,206,100))
        add(150,lambda:ob(im,84,150,18,38,fr,ln))
        plant(4,206)
        pair=((138,176),(162,176)); solo=(52,172)
    # proximity ring
    px=(pair[0][0]+pair[1][0])//2; S=Image.new('RGBA',(W,H),(0,0,0,0)); sd=ImageDraw.Draw(S); sd.ellipse([px-32,pair[0][1]-17,px+32,pair[0][1]+13],fill=(255,255,255,80),outline=(255,255,255,230),width=1); im.paste(Image.alpha_composite(im.convert('RGBA'),S).convert('RGB'))
    d=ImageDraw.Draw(im)
    ppl=[(33,95,0,'u','Noor'),(243,70,3,'d','Lena'),(279,70,4,'d','Ravi'),(243,109,7,'u','Sam'),(pair[0][0],pair[0][1],1,'r','Alex'),(pair[1][0],pair[1][1],2,'l','Mia'),(solo[0],solo[1],6,'d','Tom'),(182,112,5,'l','Zara')]
    for x,y,k,fc,n in ppl: L.append((y+.5,lambda x=x,y=y,k=k,fc=fc: person(im,x,y,k,fc,T,ln)))
    for _,f in sorted(L,key=lambda t:t[0]): f()
    big=im.resize((960,624),0).convert('RGBA'); O=Image.new('RGBA',big.size,(0,0,0,0)); o=ImageDraw.Draw(O); fnt=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',14)
    for x,y,k,fc,n in ppl:
        w=o.textlength(n,font=fnt); cy=(y-28-T-(5 if C[k][2]=='bun' else 0))*3-6; x0=x*3+3-(w+26)/2; o.rounded_rectangle([x0,cy-11,x0+w+26,cy+11],11,fill=(32,30,48,215)); o.ellipse([x0+8,cy-4,x0+16,cy+4],fill=(98,214,130)); o.text((x0+20,cy-9),n,font=fnt,fill=(255,255,255))
    big=Image.alpha_composite(big,O).convert('RGB')
    cs=Image.new('RGB',(240,44),P['fl']); pass
    cd=ImageDraw.Draw(cs)
    if v=='bright':
        for i in range(15):
            for j in range(3):
                if (i+j)%2: R(cd,i*16,j*16,16,16,P['fl2'])
    else:
        for j in range(6):
            R(cd,0,j*8,240,8,[P['fl'],P['fl2']][j%2]); cd.line([0,j*8+7,240,j*8+7],fill=P['ln'])
    for k in range(8): person(cs,14+k*30,38,k,'d',T,ln)
    return big,cs.resize((960,176),0)
if __name__=='__main__':
    import os; os.chdir(os.path.dirname(os.path.abspath(__file__)))
    a,b=scene('garden'); a.save('garden-scene.png'); b.save('garden-cast.png')
