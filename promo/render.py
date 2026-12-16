"""Render the GIKANO 32-second introduction using only repository artwork."""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "promo" / "frames"
OUT.mkdir(parents=True, exist_ok=True)
W, H, FPS, SECONDS = 1280, 720, 20, 32
FONT_DIR = Path("/System/Library/Fonts")
REGULAR = next(FONT_DIR.glob("*角ゴシック W4.ttc"))
BOLD = next(FONT_DIR.glob("*角ゴシック W7.ttc"))

def font(size, bold=False):
    return ImageFont.truetype(str(BOLD if bold else REGULAR), size)

def clamp(v, lo=0, hi=1):
    return max(lo, min(hi, v))

def ease(v):
    v = clamp(v)
    return v*v*(3-2*v)

def rgba(path):
    return Image.open(ROOT / path).convert("RGBA")

def cover(path, size=(W,H), scale=1.0):
    im = rgba(path)
    ratio = max(size[0]/im.width, size[1]/im.height)*scale
    im = im.resize((int(im.width*ratio), int(im.height*ratio)), Image.Resampling.LANCZOS)
    x = (im.width-size[0])//2
    y = (im.height-size[1])//2
    return im.crop((x,y,x+size[0],y+size[1]))

def sprite(path, height):
    im = rgba(path)
    return im.resize((round(im.width*height/im.height), height), Image.Resampling.LANCZOS)

def paste(base, im, xy, alpha=1):
    if alpha < 1:
        im = im.copy()
        im.putalpha(im.getchannel("A").point(lambda v: round(v*alpha)))
    base.alpha_composite(im, xy)

def rr(draw, box, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)

def label(draw, pos, text, size, color, bold=False, anchor=None):
    draw.text(pos, text, font=font(size,bold), fill=color, anchor=anchor, stroke_width=0)

def darken(im, opacity=145):
    im = im.copy()
    im.alpha_composite(Image.new("RGBA", im.size, (24,11,28,opacity)))
    return im

def gradient(top,bottom):
    a = Image.new("RGBA",(W,H))
    px = a.load()
    for y in range(H):
        f = y/(H-1)
        c = tuple(round(top[i]*(1-f)+bottom[i]*f) for i in range(3))+(255,)
        for x in range(W): px[x,y]=c
    return a

BG = gradient((27,11,33),(68,18,46))
CREAM = gradient((255,250,245),(250,235,235))
RUST_BG = darken(cover("public/scene/rust.webp"),105)
JS_BG = darken(cover("public/scene/javascript.webp"),130)
C_BG = darken(cover("public/scene/c.webp"),120)
LOGO = sprite("public/logo-sidebar-transparent.png",280)
CHAR = {
    "rust": sprite("public/characters/rust-cutout.png",640),
    "javascript": sprite("public/characters/javascript-cutout.png",640),
    "c": sprite("public/characters/c-cutout.png",640),
    "assembly": sprite("public/characters/assembly-cutout.png",640),
}

def sparkles(draw,t,count=19,light=False):
    for k in range(count):
        x = (k*241+103)%W
        y = (k*137+71)%H
        pulse = 0.5+0.5*math.sin(t*1.8+k)
        r = 1.5+2*pulse
        fill = (255,194,208,int(90+90*pulse)) if not light else (157,36,78,int(55+60*pulse))
        draw.ellipse((x-r,y-r,x+r,y+r),fill=fill)

def opening(t):
    im = BG.copy()
    d=ImageDraw.Draw(im,"RGBA")
    sparkles(d,t)
    d.ellipse((340,-320,1060,400),outline=(254,139,166,45),width=2)
    d.ellipse((450,-220,950,280),outline=(254,139,166,35),width=2)
    ids=["c","rust","javascript","assembly"]
    xs=[120,330,700,935]
    for i,c in enumerate(ids):
        ch=CHAR[c]
        x=xs[i]-ch.width//2
        y=148+round(12*math.sin(t*1.2+i))
        paste(im,ch,(x,y),0.48*ease((t-0.3-i*.12)/1.2))
    im.alpha_composite(Image.new("RGBA",(W,H),(27,9,28,85)))
    rr(d,(313,71,967,385),32,(255,248,247,round(246*ease(t/.7))))
    paste(im,LOGO,((W-LOGO.width)//2,96+round(15*(1-ease(t/1.4)))),ease(t/1.2))
    label(d,(W//2,456),"技術から生まれた、彼女たち。",39,(255,244,247,255),True,"mm")
    label(d,(W//2,521),"会話から始まる、もうひとつの学び。",23,(246,199,213,255),False,"mm")
    rr(d,(526,598,754,604),3,(241,125,159,200))
    return im

def lineup(t):
    im=CREAM.copy();d=ImageDraw.Draw(im,"RGBA")
    sparkles(d,t,12,True)
    label(d,(640,66),"個性の違う、4人の技術ヒロイン",39,(87,22,48,255),True,"mm")
    label(d,(640,117),"気になる子との出会いを楽しもう。",22,(138,86,105,255),False,"mm")
    items=[("rust","Rust","守りたいものがある",(156,64,83,255)),("javascript","JavaScript","好奇心のままに",(181,130,42,255)),("c","C","基礎から、一緒に",(70,93,124,255)),("assembly","Assembly","隠しヒロイン",(111,126,55,255))]
    for i,(key,name,desc,accent) in enumerate(items):
        x=42+i*305; delay=i*.15; enter=ease((t-delay)/.75)
        y=166+round((1-enter)*90)
        rr(d,(x,y,x+282,y+482),20,(255,255,255,int(244*enter)),(173,100,125,int(38*enter)),2)
        rr(d,(x+11,y+11,x+271,y+361),14,(*accent[:3],36))
        ch=CHAR[key]
        factor=350/ch.height
        small=ch.resize((round(ch.width*factor),350),Image.Resampling.LANCZOS)
        paste(im,small,(x+141-small.width//2,y+11),enter)
        rr(d,(x+20,y+376,x+262,y+379),2,accent)
        label(d,(x+21,y+398),name,28,accent,True)
        label(d,(x+21,y+440),desc,17,(91,74,82,255))
    return im

def conversation(t):
    im=RUST_BG.copy();d=ImageDraw.Draw(im,"RGBA")
    # A restrained illustration of the actual novel-style conversation screen.
    ch=CHAR["rust"]
    paste(im,ch,(690+round(10*math.sin(t*1.7)),24),1)
    im.alpha_composite(Image.new("RGBA",(W,H),(20,10,24,36)))
    rr(d,(64,68,310,111),21,(255,245,248,237))
    label(d,(88,89),"AI会話・3D・声",22,(122,34,67,255),True,"lm")
    label(d,(66,150),"話しかけるほど、",45,(255,250,250,255),True)
    label(d,(66,215),"距離が変わる。",45,(255,250,250,255),True)
    rr(d,(64,339,776,644),27,(255,251,250,241))
    rr(d,(93,366,266,405),19,(158,67,89,255))
    label(d,(180,385),"RUST",20,(255,255,255,255),True,"mm")
    line1="……来たのね。よかったら、"
    line2="あなたの時間を少し借りてもいい？"
    n=round((len(line1)+len(line2))*ease((t-.3)/2.1))
    label(d,(96,444),line1[:n],25,(66,34,46,255),False)
    if n>len(line1): label(d,(96,481),line2[:n-len(line1)],25,(66,34,46,255),False)
    rr(d,(95,551,746,614),14,(247,232,236,255),(223,190,200,255),1)
    label(d,(118,582),"所有権って、恋愛に例えると？",22,(113,52,75,255),False,"lm")
    label(d,(1117,660),"会話を楽しむ  →",21,(255,239,245,255),True)
    return im

def quiz(t):
    im=JS_BG.copy();d=ImageDraw.Draw(im,"RGBA")
    paste(im,CHAR["javascript"],(25+round(8*math.sin(t*1.4)),82),1)
    rr(d,(596,56,1212,669),27,(255,253,249,247))
    label(d,(645,102),"学びが、遊びに変わる。",34,(97,49,61,255),True)
    rr(d,(646,160,767,196),17,(246,219,134,255))
    label(d,(706,178),"QUIZ",18,(94,65,15,255),True,"mm")
    label(d,(646,235),'1 == "1" と 1 === "1"',28,(61,50,58,255),True)
    label(d,(646,280),"結果はどうなる？",28,(61,50,58,255),True)
    opts=["どちらも true","true と false","false と true","どちらも false"]
    selected=t>3.3
    for i,opt in enumerate(opts):
        y=347+i*67
        color=(249,231,237,255) if i==1 and selected else (250,247,244,255)
        border=(190,77,111,255) if i==1 and selected else (221,210,211,255)
        rr(d,(646,y,1162,y+53),12,color,border,2)
        label(d,(668,y+26),opt,20,(83,59,69,255),i==1 and selected,"lm")
        if i==1 and selected: label(d,(1133,y+25),"✓",25,(160,51,84,255),True,"mm")
    if selected:
        rr(d,(47,569,459,646),16,(255,248,230,241))
        label(d,(74,607),"正解！ 好感度 +2",25,(130,73,32,255),True,"lm")
    return im

def memory(t):
    im=C_BG.copy();d=ImageDraw.Draw(im,"RGBA")
    paste(im,CHAR["c"],(59+round(7*math.sin(t)),65),1)
    rr(d,(558,99,1208,630),28,(255,250,249,240))
    label(d,(605,150),"会話の先に、思い出が。",35,(105,42,66,255),True)
    label(d,(605,211),"好感度が上がると、特別な一言を解放。",21,(108,81,91,255))
    rr(d,(605,268,1157,320),24,(246,227,233,255))
    rr(d,(612,275,612+round(510*ease((t-.4)/2.6)),313),19,(176,80,105,255))
    label(d,(605,344),"思い出まで、あと少し",19,(126,74,91,255))
    rr(d,(605,395,1159,563),18,(255,255,255,255),(223,189,200,255),2)
    label(d,(635,435),"思い出 1 / 4 を解放",21,(174,78,105,255),True)
    label(d,(635,486),"「空けてある席」",32,(75,47,62,255),True)
    return im

def ending(t):
    im=BG.copy();d=ImageDraw.Draw(im,"RGBA")
    sparkles(d,t,26)
    for i,key in enumerate(["c","rust","javascript","assembly"]):
        ch=CHAR[key]; h=490
        small=ch.resize((round(ch.width*h/ch.height),h),Image.Resampling.LANCZOS)
        cx=[150,430,835,1110][i]
        paste(im,small,(cx-small.width//2,245+round(8*math.sin(t*1.5+i))),.63)
    im.alpha_composite(Image.new("RGBA",(W,H),(28,10,28,93)))
    rr(d,(313,58,967,392),32,(255,248,247,246))
    paste(im,LOGO,((W-LOGO.width)//2,87),1)
    label(d,(640,457),"技術から生まれた、彼女たちと話そう。",35,(255,246,249,255),True,"mm")
    rr(d,(494,547,786,610),31,(230,125,155,255))
    label(d,(640,578),"技女  GIKANO",24,(255,255,255,255),True,"mm")
    label(d,(640,661),"会話  ・  クイズ  ・  思い出",18,(250,198,214,255),False,"mm")
    return im

SCENES=[(0,4,opening),(4,10,lineup),(10,17,conversation),(17,23,quiz),(23,28,memory),(28,32,ending)]

for frame in range(FPS*SECONDS):
    t=frame/FPS
    for i,(start,end,fn) in enumerate(SCENES):
        if start<=t<end:
            local=t-start
            im=fn(local)
            if i+1<len(SCENES) and end-t<0.5:
                next_fn=SCENES[i+1][2]
                im=Image.blend(im,next_fn(0),ease((t-(end-.5))/.5))
            break
    # Light vignette; the title and cards remain readable on small displays.
    im.convert("RGB").save(OUT/f"{frame:04d}.png",compress_level=1)
    if frame%100==0: print(f"Rendered {frame}/{FPS*SECONDS}",flush=True)
print(f"Rendered {FPS*SECONDS} frames in {OUT}")
