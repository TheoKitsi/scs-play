"""Paint the SCS coastal railway and the scenery cards. Offline art tool: Pillow + NumPy."""
from math import sin, cos, pi, exp
from pathlib import Path
from random import Random
import numpy as np
from PIL import Image, ImageDraw, ImageColor

OUT = Path(__file__).resolve().parents[1] / 'img' / 'scenery'
W, H = 1600, 1000
ink = '#17234c'
cream = '#fff6cf'
rand = Random()
u, pick = rand.uniform, rand.choice


def canvas(seed, stops):
    global art, pen
    rand.seed(seed)
    colors = np.array([ImageColor.getrgb(color) for y, color in stops])
    rows = np.array([np.interp(np.arange(H), [y for y, c in stops], channel)
                     for channel in colors.T]).T
    art = Image.fromarray(np.repeat(rows.astype('uint8')[:, None], W, axis=1))
    pen = ImageDraw.Draw(art, 'RGBA')


def save(name, width=800):
    out = art.resize((width, width * H // W), Image.LANCZOS)
    grain = np.random.default_rng(42).normal(0, 1.65, (out.height, out.width, 1))
    out = Image.fromarray(np.clip(np.array(out) + grain, 0, 255).astype('uint8'))
    out.save(OUT / (name + '.webp'), quality=88, method=6)


def poly(c, *p):
    pen.polygon(p, fill=c)


def line(c, w, *p):
    pen.line(p, fill=c, width=max(1, round(w)), joint='curve')


def box(c, x, y, w, h):
    pen.rectangle((x, y, x + w, y + h), fill=c)


def dot(c, x, y, r, h=None):
    h = r if h is None else h
    pen.ellipse((x - r, y - h, x + r, y + h), fill=c)


def glow(x, y, r, color, intensity=1):
    # Additive light through the haze.
    yy, xx = np.ogrid[:H, :W]
    light = np.exp(-((xx-x)**2 + (yy-y)**2) / r**2)[:, :, None]
    art.paste(Image.fromarray(np.minimum(255, np.asarray(art) + light * np.array(color) * intensity).astype('uint8')))


def star(x, y, size, c=cream):
    poly(c, x-size, y, x-size*.16, y-size*.19, x, y-size*1.6, x+size*.16, y-size*.19,
         x+size, y, x+size*.16, y+size*.19, x, y+size*1.6, x-size*.16, y+size*.19)


def cloud(x, y, scale, colors):
    # Accumulate overlapping, ragged puffs on each sunlit edge.
    puffs = []
    for i in range(32):
        dx = u(-2, 2)
        puffs.append((x+dx*scale, y-u(0, 1.75)*scale*(1-abs(dx)/2)**.7,
                      scale*u(.19, .74)*(1-abs(dx)/2)**.34))
    for i, c in enumerate(colors):
        for a, b, r in puffs:
            a, b = a-i*r*.17, b+i*r*.21
            dot(c, a, b, r, r*.82)
            for j in range(16):
                t = u(0, 2*pi)
                dot(c, a+r*cos(t)*.91, b+r*sin(t)*.76, r*u(.03, .24))
        for j in range(28):
            dot(c, x+scale*u(-2.3, 2.3), y+scale*u(-.1, .34), scale*u(.1, .85), scale*u(.007, .04))


def mountains(y, height, color, phase):
    chain = []
    for x in range(-4, W+5, 4):
        a = x*.007+phase
        top = y-height*(.56+.31*sin(a)+.11*sin(a*2.7)+.07*sin(a*5.2)+.03*cos(a*14))+u(-2, 2)
        chain.extend((x, top))
    poly(color, *chain, W, y+10, 0, y+10)


def sea(y, x, sky, deep, shine):
    a, b = np.array(ImageColor.getrgb(sky)), np.array(ImageColor.getrgb(deep))
    for j in range(y, H):
        c = tuple((a+(b-a)*((j-y)/(H-y))**.62).astype(int))
        line(c, 1, 0, j, W, j)
    for i in range(2300):
        j = u(y, H)
        k = (j-y)/(H-y)
        dot(pick(('#ffffff50', '#10215822', '#ffbcbb55')), u(0,W), j, u(1, 26)*(1+k), u(.4, 1.3)*(1+k))
    for i in range(840):
        j = u(y, H)
        dx = rand.gauss(0, (j-y)*.34+46)
        dot(pick(shine), x+dx, j, u(3, 27)*exp(-abs(dx)/230), u(.4, 2))
        if i % 53 == 0:
            star(x+dx, j, u(3, 10))


def sky(phase='dusk'):
    day = phase == 'day'
    night = phase == 'night'
    if night:
        stops = [(0,'#111347'),(370,'#454eab'),(578,'#ee91bc')]
        clouds = ['#d58ac5','#796abe','#4e4c9f','#373978']
    elif day:
        stops = [(0,'#1364c0'),(320,'#44beef'),(570,'#ffefe1')]
        clouds = ['#fffefa','#fdf5ec','#cce6ff','#accff2']
    else:
        stops = [(0,'#263f9b'),(155,'#6074cc'),(350,'#fc92ab'),(485,'#ffb580'),(560,'#fff6b8')]
        clouds = ['#ffefbf','#ffb18e','#ee88a5','#916bbc']
    canvas(phase, stops)
    for x, y, r in [(30,305,170),(395,370,75),(1310,305,139),(1590,205,202),
                    (970,437,54),(205,431,62),(532,452,34)]:
        cloud(x, y, r, clouds)
    for i in range(100):
        x, y = u(-80,W), u(80,480)
        if abs(x-790) > 160 or y < 300:
            dot(pick(clouds[:2])+'68', x, y, u(6,123), u(1,4))
    if night:
        for i in range(510):
            a, b = u(0,W), u(0,440)
            dot('#fff8dfb0', a, b, u(.2,1.9))
            if not i%24:
                star(a,b,u(3,10))
    sun = (808, 180 if night or day else 473)
    glow(*sun, 292, (28,43,54) if night else (118,66,8))
    glow(*sun, 94, (55,65,58))
    dot('#fffee1', *sun, 54 if night else 46)
    mountains(562, 99, '#7060a8' if night else '#839bd3' if day else '#dc8291', 2)
    mountains(568, 69, '#434383' if night else '#537dc0' if day else '#916499', 1)
    sea(564, sun[0], '#928ae2' if night else '#57dbef' if day else '#ffba9e',
        '#242957' if night else '#106ec1' if day else '#4346a0',
        ['#fff9de','#cbf5ff99'] if night or day else ['#ffffd8','#ffedac','#ffb172'])
    for i in range(9):
        x,y = u(500,1100), u(212,409)
        r = u(4,17)
        line(ink, 2, x-r,y-r*.4,x-r*.42,y-r*.45,x,y,x+r*.35,y-r*.64,x+r,y-r*.85)


def foliage(x, y, r, colors):
    for i, color in enumerate(colors):
        for j in range(58):
            a = u(0,2*pi)
            d = r*u(.12,1)
            px, py = x+cos(a)*d, y+sin(a)*d*(.66-i*.09)-i*r*.19
            s = r*u(.025,.31)/(i*.65+1)
            dot(color, px, py, s, s*.78)
            for k in range(5):
                dx, dy = px+u(-s,s), py+u(-s,s)
                poly(color, dx, dy, dx+s*.25, dy-s*.5, dx+s*.6, dy-s*.67, dx+s*.38, dy)


def town(edge, direction):
    for row in range(6):
        x = edge
        while -80 < x < 1660:
            y = 566+row*36-abs(x-edge)*.29+u(-15,15)
            w, h = u(22,51)+row*8, u(14,49)+row*4
            box('#434074',x,y,w,360)
            box(pick(('#ffb499','#e58992','#9b6a92','#7971ab')), x, y-h,w,h)
            box('#4f447d', x,y-h,w*.32,h)
            poly(pick(('#393868','#594785','#794677')), x-6,y-h,x+w*.17,y-h-w*.19,
                 x+w*.88,y-h-w*.19,x+w+5,y-h)
            line('#ffca90',2,x+w*.17,y-h-w*.19,x+w*.88,y-h-w*.19)
            for j in range(3):
                box(pick(('#fdd491','#ff9355','#433767')),x+w*(.4+j*.18),y-h+7,w*.12,h*.31)
            if u(0,1)<.25:
                line(ink,1,x+5,y-h-25,x+5,y-h,x+5,y-h-20,x+19,y-h-20)
            x += direction*w*.95
        edge += direction*44


def cables(x, y, end, rise, count, sag):
    for i in range(count):
        line(ink, 2 if not i else 1, *[v for j in range(81) for v in
             (x+(end-x)*j/80,y+i*13+rise*j/80+sag*j*(80-j)/1600)])


def train(y):
    for x in range(-30,W,263):
        box('#302953', x,y,46,440)
        box('#9e5874', x+37,y,10,440)
        poly(ink, x-38,y+12,x+85,y+12,x+46,y+74,x,y+74)
    box(ink,0,y,W,35)
    box('#724061',0,y+7,W,6)
    for x in range(0,W,22):
        box('#32305d',x,y-8,15,8)
    for x in range(0,W,370):
        line('#332752',6,x+40,y-201,x+40,y)
        line('#332752',4,x+40,y-180,x+92,y-154,x+39,y-154)
        cables(x+40,y-179,x+410,0,2,17)
    line(ink,2,0,y-142,W,y-142)
    for x in range(-80,990,365):
        for a in range(3):
            box('#4f4a6b',x+38+a*102,y-116,71,20)
        line(ink,4,x+119,y-107,x+171,y-126,x+132,y-141,x+110,y-141,x+177,y-141)
        poly(ink,x,y-95,x+11,y-108,x+349,y-108,x+360,y-95,x+360,y-12,x,y-12)
        box('#ba2846',x+3,y-97,354,84)
        box('#ff7351',x+6,y-104,347,5)
        box('#fff1ca',x+2,y-87,355,44)
        box('#fb9360',x+2,y-38,355,4)
        for j in range(12):
            a = x+9+j*29
            if j in (1,5,9):
                box('#822338',a-2,y-93,29,77)
                box('#cc4652',a,y-90,25,71)
            box(ink,a+2,y-82,21,34)
            box(pick(('#ffe3a2','#faae80','#ffb088')),a+4,y-80,17,28)
            line('#614564',2,a+3,y-65,a+22,y-65)
            poly('#fff4d888',a+4,y-79,a+15,y-79,a+4,y-58)
        box(ink,x+16,y-15,327,16)
        if x>600:
            box('#ffcf7e',x+339,y-36,20,11)
            glow(x+355,y-31,22,(112,64,32))


def crossing():
    for x in (136,1426):
        box(ink,x,64,21,H)
        box('#ad5c77',x+18,64,3,H)
        for y in (95,155,298):
            line(ink,8,x-65,y,x+87,y)
            for dx in (-59,-40,53,79):
                box(ink,x+dx,y-14,6,16)
        for y in (199,240,258,355):
            box('#503660',x-3,y,27,6)
        box(ink,x-42,203,40,90)
        line(ink,5,x-37,225,x+31,225,x+38,190,x+87,177)
    for y in (79,140,283):
        cables(78,y,1367,-8,3,102 if y<100 else 69)
        cables(78,y,-42,-93,3,9)
        cables(1367,y,1690,-94,3,20)
    cables(175,215,1465,-100,2,124)


def coast(phase='dusk'):
    sky(phase)
    town(491,-1)
    town(1160,1)
    train(799)
    crossing()
    if phase == 'dusk':
        glow(810,503,165,(61,34,11))
    for x in range(-30,1680,64):
        y = 1000 - max(0,abs(800-x)-450)*.81+u(-28,27)
        foliage(x,y,108,['#151e40','#282959','#56356a','#b05077'])
    for i in range(92):
        x = u(0,W)
        y = u(960,1100)-max(0,abs(800-x)-450)*.55
        for a in range(5):
            dot('#ff9bb5',x+cos(a*1.256)*7,y+sin(a*1.256)*7,5)
        dot('#ffe392',x,y,3)
    if phase == 'night':
        box('#15126168',0,0,W,H)
        glow(808,180,158,(65,82,80))
        for x in range(0,1009,18):
            dot('#fff8c6',x,735,4,8)
        for i in range(112):
            star(u(5,1595),u(748,998),u(1,6),'#ffdf95')
    if phase == 'morning':
        box('#ffa5b946',0,0,W,H)
        glow(730,540,470,(80,65,41))
        for i in range(26):
            dot('#fff5e224',u(0,1600),u(426,637),u(146,463),u(3,14))
    save('coast' if phase == 'dusk' else 'coast-'+phase,1600)


def garden(zone):
    sky(['day','night','dusk'][zone])
    if zone == 0:
        # Vermilion bridge and shrine.
        for x in (780,1050):
            box('#b3294b',x,281,34,340)
            box('#ff775c',x+27,281,7,340)
            box(ink,x-6,567,46,54)
        box('#ef5040',702,349,460,24)
        poly('#ae2840',658,228,937,247,1207,228,1146,282,725,282)
        line(ink,22,638,223,765,242,937,247,1110,242,1220,223)
        box('#803848',906,271,52,79)
        line('#ffc55e',5,914,337,914,294,950,294,950,337,914,337)
        for j in range(3):
            line(ink if j==0 else '#d22f40',32 if j==0 else 13,
                 *[p for x in range(-50,1661,10) for p in (x,804-j*49+(x-800)**2*.00022)])
        for x in range(0,1650,100):
            y = 804+(x-800)**2*.00022
            box('#ba2642',x,y-135,17,128)
            dot('#ffcc68',x+8,y-136,13)
        for x in (200,1470):
            line('#443353',75,x,933,x+56,590,x-86,291,x+100,104)
            for j in range(14):
                a,b = x+u(-380,395),u(22,409)
                line('#62375b',27,x,536,a,b)
                foliage(a,b,u(90,180),['#a44280','#e970a4','#ffa7c6','#ffe2d9'])
        for i in range(174):
            dot('#ffdce9',u(0,W),u(0,H),u(3,10),3)
    elif zone == 1:
        for x in (74,275,495,730,963,1190,1380):
            y = 368+125*cos(x*.007)
            poly('#32388c',x-100,660,x,y-177,x+107,690)
            poly('#94f8ff',x,y-177,x+107,690,x+48,651)
            poly('#78b4ef',x-89,643,x,y-114,x-13,552)
            line('#d7fffc',5,x-90,y+230,x,y-177,x+46,y+117)
            box('#294882',x-117,642,234,30)
            for j in range(18):
                box('#82e6f757',x+u(-80,80),672,u(2,30),340)
            star(x,y-177,17)
    else:
        for r in (156,193,201,280):
            pen.ellipse((800-r,413-r,800+r,413+r),outline='#ffec9d',width=9)
        for i in range(24):
            a=i*pi/12
            line('#ffe19b',8,800+cos(a)*196,413+sin(a)*196,800+cos(a)*252,413+sin(a)*252)
        for x in range(70,1640,180):
            y = 600+122*sin(x*.01)
            box('#854674',x-49,y,98,440)
            box('#ffb16d',x+6,y,42,440)
            for j in range(3):
                a = y-j*73
                box('#a54e5e',x-35,a-36,70,42)
                poly('#673161',x-93,a,x-35,a-34,x,a-93,x+35,a-34,x+93,a)
                line('#ffcd75',9,x-92,a,x,a+6,x+93,a)
        for x in (0,465,1030,1520):
            cloud(x,1030,174,['#fff4bf','#ffbf96','#e884a4'])
    save(['seed','mirrors','palace'][zone],960)


def districts():
    sky('day')
    poly('#ffd899',0,785,589,869,1600,740,1600,1000,0,1000)
    for x,y,r in [(1230,630,167),(557,438,340)]:
        line('#874050',15,x,y-85,x-42,y+470)
        for i in range(8):
            a=x-r+i*r/4
            c='#ff4851' if i%2 else '#fff8d8'
            poly(c,x,y-r*.55,a,y,a+r/4,y)
            dot(c,a+r/8,y,r/8,r*.13)
        dot('#ffef98',x,y-r*.55,12)
    save('optics')
    sky('night')
    for x in (4,1255,662):
        y=571 if x!=662 else 473
        dot('#242858',x,y,301)
        pen.arc((x-298,y-298,x+298,y+298),180,352,fill='#7ecbff',width=14)
        box('#242858',x-323,y,646,600)
        box('#5873bd',x-323,y,646,19)
        for j in range(7):
            box('#ffdc94',x-248+j*79,y+116,41,97)
    line(ink,97,648,326,1057,124)
    line('#87a2d8',49,650,290,1031,101)
    line(ink,143,996,155,1057,124)
    save('observatory')
    sky('day')
    train(778)
    poly('#232b54',0,0,1600,0,1165,184,0,277)
    for x in (130,502,1390):
        box(ink,x,129,39,758)
        box('#5a78a7',x,129,8,758)
    dot(ink,931,229,123)
    dot(cream,931,229,111)
    line(ink,12,931,140,931,229,990,245)
    box('#ffbf61',0,847,W,32)
    save('station')
    sky('night')
    town(670,-1)
    town(937,1)
    for x in (21,317,626,1190,1490):
        cloud(x,52,249,['#bb7de2','#604694','#3a316f','#252358'])
    glow(727,380,237,(87,111,125))
    poly('#faffff',926,0,572,426,709,411,501,842,811,354,665,369,999,0)
    save('storm')
    sky('dusk')
    for x in range(0,1640,266):
        box('#343059',x,0,25,H)
    for y in (122,691,790):
        box('#332456',0,y,W,28)
    window = art.copy()
    box('#1b534e',189,111,1183,565)
    pen.rectangle((189,111,1372,676),outline='#7f4745',width=27)
    for x,y,r in [(437,368,113),(1002,455,71)]:
        pen.ellipse((x-r,y-r,x+r,y+r),outline='#fffcd3',width=5)
        line('#fffcdf',6,x-r,y+96,x+r,y-97,x+r,y+96,x-r,y+96)
    line('#ffdd96',12,360,642,580,642)
    for x in range(-80,1620,392):
        box('#8b4857',x,789,325,214)
        box('#f69a61',x-17,757,359,51)
        box('#ffd297',x-17,757,359,12)
    save('calculus')
    art.paste(window)
    for x in (450,931):
        line('#562d44',49,x,1064,729,132)
    box('#893d46',358,180,784,570)
    box('#fff4cd',381,202,738,520)
    box('#6ac1de',423,251,651,400)
    dot('#fff49c',862,391,70)
    poly('#726cb3',423,651,708,339,896,545,1073,487,1073,651)
    poly('#f9efea',607,450,708,339,809,449,700,411)
    box('#6a3046',327,741,848,38)
    for i,c in enumerate(['#ff5679','#ffb834','#65c1c9','#7278e4']):
        dot(c,1234+i*72,844,37)
    save('atelier')
    art.paste(window)
    for x in range(62,1640,258):
        for y in (183,524,865):
            line('#533867',22,x-129,y,x,y-171,x+129,y,x,y+171,x-129,y)
            poly(pick(('#a571ffb0','#ffab58aa','#66e4edbb')),x-115,y,x,y-152,x+115,y,x,y+152)
    for x,y,r in [(836,487,271),(1232,685,136),(437,701,111)]:
        poly('#abf7ff',x,y-r,x-r*.7,y,x,y+r,x+r*.7,y)
        poly('#7478ea',x,y+r,x-r*.7,y,x,y-r*.2,x+r*.69,y)
        poly('#d599ff',x,y+r,x,y-r*.2,x+r*.69,y)
        line('#fff',9,x-r*.7,y,x,y-r,x+r*.7,y)
        star(x,y-r,50)
    save('prism')
    box('#291934',0,0,W,H)
    for y in range(0,H,212):
        for x in range(0,W,33):
            h=u(112,189)
            box(pick(('#ba5451','#462648','#276670','#b57446','#683052')),x,y+190-h,29,h)
            box('#fcb86d',x+3,y+210-h,20,7)
            box('#e99357',x+2,y+161,25,4)
        box('#713744',0,y+190,W,18)
    glow(1007,476,493,(162,76,15))
    for k in (-1,1):
        poly('#f9ac6e',800,860,800+k*533,731,800+k*533,370,800,451)
        poly('#ffe8a6',800,823,800+k*491,697,800+k*491,326,800+k*172,354,800,438)
        for i in range(8):
            line('#ba7372',8,800+k*78,457+i*42,800+k*220,406+i*42,800+k*407,386+i*42)
    save('archive')
    sky('night')
    for h in (178,463):
        cables(0,h-159,1600,0,1,160)
        for x in range(88,1600,201):
            y=h-159+160*x*(1600-x)/640000+116
            glow(x,y,130,(118,36,9))
            box(ink,x-41,y-126,82,252)
            dot('#ff4756',x,y,85,110)
            dot('#ff9851',x,y,65,106)
            dot('#ffe691',x,y,39,86)
            for j in range(-3,4):
                line('#bb355762',3,x-78,y+j*21,x+78,y+j*21)
            line('#f74575',8,x,y+121,x,y+162)
    save('festival')
    canvas('music',[(0,'#101345'),(561,'#804fb2'),(1000,'#241235')])
    for x in range(65,W,42):
        h=122+113*sin(x*.013)+u(0,175)
        box('#67dbee' if x<780 else '#ff8bcd',x,313-h*.5,29,h)
    for x in (70,1226):
        box(ink,x,115,300,496)
        for y,r in ((249,73),(472,118)):
            dot('#976acc',x+151,y,r)
            dot('#342950',x+151,y,r*.92)
            dot('#96ceff',x+151,y,r*.37)
    box(ink,0,651,W,368)
    for j in range(21):
        box('#fff2ed',j*77,682,72,248)
    for j in range(21):
        if j%7 not in (2,6):
            box('#26183a',j*77+52,672,40,161)
    save('studio')
    canvas('neon',[(0,'#201449'),(660,'#a950da'),(1000,'#151859')])
    for side in (-1,1):
        for j in range(8):
            x=800+side*(135+j*115)
            y=u(-30,359)-j*22
            box('#202053',x-95,y,200,671-y+j*26)
            c=pick(('#fc63b8','#56fbf5','#ff665c'))
            for a in range(6):
                box('#6f4db5',x-64,y+a*55,135,25)
            glow(x,y+265,162,(58,22,89))
            box(c,x-83,y+122,112,347)
            box('#412357',x-72,y+133,90,325)
            for k in range(3):
                star(x-27,y+201+k*93,29,c)
            box(c+'89',x-30,738+j*29,68,340)
    for i in range(790):
        x,y=u(0,W),u(0,H)
        line('#ffeaff4d',1,x,y,x-9,y+49)
    save('neon')


if __name__ == '__main__':
    for light in ('dusk','day','morning','night'):
        coast(light)
    districts()
    for index in range(3):
        garden(index)
