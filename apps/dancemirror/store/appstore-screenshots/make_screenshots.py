import sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
U='/mnt/user-data/uploads/'
OUT=sys.argv[1]
F='/usr/share/fonts/opentype/inter/'
def font(name,size): return ImageFont.truetype(F+name,size)
RED=(242,22,52); BG=(10,10,13)

def src(name): return Image.open(U+name+'.png').convert('RGB')

def blur_region(im, box, r=38, dim=0.72):
    reg=im.crop(box).filter(ImageFilter.GaussianBlur(r))
    reg=Image.eval(reg, lambda v:int(v*dim))
    im.paste(reg, box[:2]); return im

def rounded(im, box, radius, fill):
    d=ImageDraw.Draw(im); d.rounded_rectangle(box, radius, fill=fill)

def label(im, xy, text, size=40, bg=(40,40,44,200)):
    d=ImageDraw.Draw(im,'RGBA'); f=font('Inter-Medium.otf',size)
    w=d.textlength(text,font=f); x,y=xy
    d.rounded_rectangle((x,y,x+w+44,y+size+30),18,fill=bg); d.text((x+22,y+12),text,font=f,fill='white')

def status_bar(im, black=True):
    d=ImageDraw.Draw(im)
    if black: d.rectangle((0,0,im.width,150),fill=(0,0,0))
    d.text((112,40),"9:41",font=font('Inter-SemiBold.otf',54),fill='white')
    # signal
    x=880
    for i,h in enumerate([16,24,32,40]): d.rounded_rectangle((x+i*17,100-h,x+i*17+11,100),3,fill='white')
    # wifi
    cx,cy=990,104
    for r,wd in [(44,9),(30,9),(14,0)]:
        if wd: d.arc((cx-r,cy-r,cx+r,cy+r),225,315,fill='white',width=wd)
        else: d.pieslice((cx-r,cy-r,cx+r,cy+r),225,315,fill='white')
    # battery
    d.rounded_rectangle((1036,64,1100,98),10,outline='white',width=3)
    d.rounded_rectangle((1042,70,1094,92),6,fill='white')
    d.rounded_rectangle((1104,74,1110,88),2,fill='white')
    return im

def music_tile(im, box):
    x0,y0,x1,y1=box; w,h=x1-x0,y1-y0
    t=Image.new('RGB',(w,h))
    td=ImageDraw.Draw(t)
    for y in range(h):
        k=y/h; td.line([(0,y),(w,y)],fill=(int(120-70*k),int(10+4*k),int(28+10*k)))
    # glow
    g=Image.new('L',(w,h),0); ImageDraw.Draw(g).ellipse((w*0.1,h*0.05,w*0.9,h*0.75),fill=120)
    g=g.filter(ImageFilter.GaussianBlur(50)); t=Image.composite(Image.new('RGB',(w,h),(255,70,90)),t,g)
    td=ImageDraw.Draw(t)
    # note
    cx,cy=w*0.5,h*0.38; s=w/374
    td.ellipse((cx-70*s,cy+20*s,cx+0*s,cy+75*s),fill='white')
    td.rectangle((cx-10*s,cy-95*s,cx+2*s,cy+50*s),fill='white')
    td.polygon([(cx-10*s,cy-95*s),(cx+70*s,cy-70*s),(cx+70*s,cy-40*s),(cx-10*s,cy-65*s)],fill='white')
    # wave bars
    import math
    n=19; bw=w*0.6/n
    for i in range(n):
        hh=(0.25+0.75*abs(math.sin(i*1.3)))*h*0.12
        bx=w*0.2+i*bw; td.rounded_rectangle((bx,h*0.80-hh,bx+bw*0.55,h*0.80+hh),4,fill=(255,255,255) if i<12 else (255,170,180))
    m=Image.new('L',(w,h),0); ImageDraw.Draw(m).rounded_rectangle((0,0,w-1,h-1),int(30*s),fill=255)
    im.paste(t,(x0,y0),m)

def keep_skeleton(orig, im, box):
    reg=orig.crop(box); px=reg.load(); W,H=reg.size
    m=Image.new('L',reg.size,0); mp=m.load()
    gray=Image.new('L',reg.size,0); gp=gray.load()
    for x in range(W):
        for y in range(H):
            r,g,b=px[x,y]
            if g>85 and g-r>30 and b-r>15: mp[x,y]=255
            elif min(r,g,b)>175 and max(r,g,b)-min(r,g,b)<28: gp[x,y]=255
    m=m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3))
    near=m.filter(ImageFilter.MaxFilter(25))
    dots=ImageChops.multiply(gray,near).filter(ImageFilter.MaxFilter(3))
    glow=m.filter(ImageFilter.GaussianBlur(12))
    base=im.crop(box)
    base=Image.composite(Image.new('RGB',reg.size,(90,255,210)),base,glow.point(lambda v:int(v*0.5)))
    base=Image.composite(Image.new('RGB',reg.size,(80,235,195)),base,m.filter(ImageFilter.GaussianBlur(1)))
    base=Image.composite(Image.new('RGB',reg.size,(245,245,245)),base,dots.filter(ImageFilter.GaussianBlur(1)))
    im.paste(base,box[:2])

# ---- per-screen edits ----
def emoji(im, center, size, ch="\U0001F60E"):
    f=ImageFont.truetype('/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf',109)
    e=Image.new('RGBA',(160,160),(0,0,0,0))
    ImageDraw.Draw(e).text((8,8),ch,font=f,embedded_color=True)
    e=e.crop(e.getbbox()).resize((size,size),Image.LANCZOS)
    im.paste(e,(center[0]-size//2,center[1]-size//2),e)
def s_song(): return status_bar(src('76306fcc-IMG_3354'))
def s_score(): return status_bar(src('318b494d-IMG_3337'))
def s_side(): return status_bar(src('28b47ed3-IMG_3344'))
def s_progress(): return status_bar(src('6359ee3f-IMG_3339'))
def s_journey(): return status_bar(src('92b05d48-IMG_3345'))
def s_best(): return status_bar(src('c4eeb095-IMG_3338'))
def s_setup():
    im=src('6ad13aee-IMG_3335'); emoji(im,(958,488),300)
    band=im.crop((0,0,1170,160)).filter(ImageFilter.MedianFilter(31)).filter(ImageFilter.GaussianBlur(30)); im.paste(band.crop((0,0,1170,150)),(0,0))
    shade=Image.new('L',(1170,260),0); sd=ImageDraw.Draw(shade)
    for y in range(260): sd.line([(0,y),(1170,y)],fill=int(140*(1-y/260)))
    top=im.crop((0,0,1170,260)); im.paste(Image.composite(Image.new('RGB',(1170,260),(0,0,0)),top,shade),(0,0))
    return status_bar(im, black=False)

FRAMES=[
 ("01-side", s_side, [("Dance it.",False),("See it.",True)], "Your moves next to the dance, joint by joint"),
 ("02-score", s_score, [("A score for",False),("every take",True)], "Know which steps landed, and how early or late you were"),
 ("03-progress", s_progress, [("Watch yourself",False),("get better",True)], "Every take scored, from your first try to your best"),
 ("04-setup", s_setup, [("Slow it down.",False),("Nail it.",True)], "0.25× to 1× speed, count-ins, and live colours while you record"),
 ("05-song", s_song, [("Dance to",False),("any song",True)], "Add an MP3 or M4A and see your skeleton move to it"),
 ("06-journey", s_journey, [("Share your",False),("journey",True)], "Ready-made videos with your score and progress"),
 ("07-best", s_best, [("Post your",False),("best take",True)], "Free, private, and it all stays on your phone"),
]

def phone(screen, width):
    sw=width; sh=int(screen.height*sw/screen.width)
    scr=screen.resize((sw,sh),Image.LANCZOS)
    bez=int(sw*0.028); R=int(sw*0.135)
    W,H=sw+2*bez, sh+2*bez
    ph=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ph)
    d.rounded_rectangle((0,0,W-1,H-1),R+bez,fill=(28,28,32,255))
    d.rounded_rectangle((3,3,W-4,H-4),R+bez-3,outline=(70,70,78,255),width=3)
    m=Image.new('L',(sw,sh),0); ImageDraw.Draw(m).rounded_rectangle((0,0,sw-1,sh-1),R,fill=255)
    ph.paste(scr,(bez,bez),m)
    # dynamic island
    iw,ih=int(sw*0.30),int(sw*0.085); ix=(W-iw)//2; iy=bez+int(sw*0.03)
    d.rounded_rectangle((ix,iy,ix+iw,iy+ih),ih//2,fill=(0,0,0,255))
    return ph

def compose(key, fn, head, sub):
    Wc,Hc=1290,2796
    c=Image.new('RGB',(Wc,Hc),BG)
    g=Image.new('L',(Wc,Hc),0); gd=ImageDraw.Draw(g)
    gd.ellipse((-300,1100,Wc+300,3300),fill=150); gd.ellipse((700,-500,1700,500),fill=70)
    g=g.filter(ImageFilter.GaussianBlur(220))
    c=Image.composite(Image.new('RGB',(Wc,Hc),(150,10,32)),c,g)
    d=ImageDraw.Draw(c)
    fh=font('InterDisplay-Black.otf',132); y=150
    for text,red in head:
        w=d.textlength(text,font=fh); d.text(((Wc-w)/2,y),text,font=fh,fill=RED if red else 'white'); y+=150
    fs=font('Inter-Medium.otf',46)
    # wrap sub
    words=sub.split(); lines=[]; cur=""
    for wd in words:
        t=(cur+" "+wd).strip()
        if d.textlength(t,font=fs)>1060: lines.append(cur); cur=wd
        else: cur=t
    lines.append(cur); y+=28
    for ln in lines:
        w=d.textlength(ln,font=fs); d.text(((Wc-w)/2,y),ln,font=fs,fill=(178,178,186)); y+=62
    ph=phone(fn(), 1000)
    sh=Image.new('L',(ph.width+200,ph.height+200),0)
    sh.paste(ph.split()[3].point(lambda v: 170 if v else 0),(100,100)); sh=sh.filter(ImageFilter.GaussianBlur(50))
    top=max(y+60, 760)
    px=(Wc-ph.width)//2
    c.paste((0,0,0),(px-100,top-60),sh)
    c.paste(ph,(px,top),ph)
    c.save(f"{OUT}/{key}.png",optimize=True)
    return c

import os; os.makedirs(OUT,exist_ok=True)
only=sys.argv[2:] 
for k,fn,h,s in FRAMES:
    if only and k not in only: continue
    compose(k,fn,h,s)
