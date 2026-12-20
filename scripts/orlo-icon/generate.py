# Draws the Orlo icon: an O resting in an open envelope, against one sky per app theme, as 1024px SVG masters beside this file.
# The -small drawings are larger in the tile with heavier lines, for 32px and under.
#   cd scripts/orlo-icon && python3 generate.py
# assets/orlo-icon.* and orlo/img/icon-*.webp are exported from these.
import math
def apple(x,y,w,h,r):
    # UIKit/AppKit continuous corner
    a=[1.52866483,1.08849323,.86840689,.66993427,.065496,.63149399,.07491176,.37282392,.16905899]
    X=lambda v:f"{v:.2f}"
    def corner(fx,fy,swap):
        P=lambda u,v:(f"{X(fx(v if swap else u))},{X(fy(u if swap else v))}")
        return (P(a[0]*r,0),f"C{P(a[1]*r,0)} {P(a[2]*r,0)} {P(a[3]*r,a[4]*r)} L{P(a[5]*r,a[6]*r)} C{P(a[7]*r,a[8]*r)} {P(a[8]*r,a[7]*r)} {P(a[6]*r,a[5]*r)} C{P(0,a[2]*r)} {P(0,a[1]*r)} {P(0,a[0]*r)}")
    L=lambda v:x+v; R=lambda v:x+w-v; T=lambda v:y+v; B=lambda v:y+h-v
    s1,c1=corner(R,T,False); s2,c2=corner(R,B,True); s3,c3=corner(L,B,False); s4,c4=corner(L,T,True)
    return f"M{s1} {c1} L{s2} {c2} L{s3} {c3} L{s4} {c4} Z"
TILE=apple(0,0,1024,1024,229)
def ann(cx,cy,ro,ri): return f"M{cx-ro},{cy} a{ro},{ro} 0 1 0 {2*ro},0 a{ro},{ro} 0 1 0 {-2*ro},0 Z M{cx-ri},{cy} a{ri},{ri} 0 1 1 {2*ri},0 a{ri},{ri} 0 1 1 {-2*ri},0 Z"
def lg(i,stops,v=(0,0,0,1)):
    s=''.join(f'<stop offset="{t[0]}" stop-color="{t[1]}"'+(f' stop-opacity="{t[2]}"' if len(t)>2 else '')+'/>' for t in stops)
    return f'<linearGradient id="{i}" x1="{v[0]}" y1="{v[1]}" x2="{v[2]}" y2="{v[3]}">{s}</linearGradient>'
blur=lambda i,s:f'<filter id="{i}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="{s}"/></filter>'
BL=('#4C9BFF','#1565D8','#0A48AE','#04286E','#E4F1FF')
def ring(cx,cy,ro,ri,s,sh,so,spec=True,drop=1):
    w=ro-ri; d=ann(cx,cy,ro,ri); k=ro/206
    ci=lambda r,g,wd,f:f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="url(#{g})" stroke-width="{wd}" filter="url(#{f})"/>'
    b=f'<path d="{d}" fill="{sh}" opacity="{so}" transform="translate(0 {40*drop*k:.0f})" filter="url(#b24)"/><path d="{d}" fill="{sh}" opacity="{so}" transform="translate(0 {10*k:.0f})" filter="url(#b6)"/>'
    b+=f'<clipPath id="sc"><path clip-rule="evenodd" d="{d}"/></clipPath><path d="{d}" fill="url(#s1)"/><g clip-path="url(#sc)">'
    b+=ci(ro,'dkO',w*.5,'b16')+ci(ri,'dkI',w*.34,'b10')+ci(ro-w*.10,'hiO',w*.16,'b6')+ci(ri+w*.07,'hiI',w*.09,'b6')+ci(ro-1,'hiO',5,'b3')+'</g>'
    if spec:
        rm=(ro+ri)/2+w*.12; p=lambda a:(cx+rm*math.cos(math.radians(a)),cy+rm*math.sin(math.radians(a)))
        (x1,y1),(x2,y2)=p(-142),p(-74)
        b+=f'<path d="M{x1:.1f},{y1:.1f} A{rm:.1f},{rm:.1f} 0 0 1 {x2:.1f},{y2:.1f}" fill="none" stroke="{s[4]}" stroke-opacity=".62" stroke-width="{w*.15:.1f}" stroke-linecap="round" filter="url(#b6)"/>'
    return b
def sdefs(s):
    return (lg('s1',[(0,s[0]),(.5,s[1]),(1,s[2])])+lg('hiO',[(0,s[4],1),(.38,s[4],0)])+lg('hiI',[(.55,s[4],0),(1,s[4],.85)])
      +lg('dkO',[(.45,s[3],0),(1,s[3],.95)])+lg('dkI',[(0,s[3],.75),(.5,s[3],0)])+''.join(blur(f'b{n}',n) for n in (3,6,10,16,24,38))
      +f'<clipPath id="t"><path d="{TILE}"/></clipPath>')
def wrap(defs,body,rim=('#fff',.55,'#000',.22)):
    defs+=lg('rim',[(0,rim[0],rim[1]),(.3,rim[0],rim[1]*.15),(.7,rim[2],rim[3]*.2),(1,rim[2],rim[3])])
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>{defs}</defs><g clip-path="url(#t)">{body}<path d="{TILE}" fill="none" stroke="url(#rim)" stroke-width="9"/></g></svg>'
def shd(d,c,o,dy,f): return f'<path d="{d}" fill="{c}" opacity="{o}" transform="translate(0 {dy})" filter="url(#{f})"/>'
R='<rect width="1024" height="1024" fill="url(#bg)"/>'
def poly(pts):
    """Closed polygon with a true arc on each corner: (x, y, radius)."""
    n=len(pts); o=[]
    for i,(x,y,r) in enumerate(pts):
        a=pts[i-1]; b=pts[(i+1)%n]
        u=(a[0]-x,a[1]-y); v=(b[0]-x,b[1]-y); lu=math.hypot(*u); lv=math.hypot(*v)
        u=(u[0]/lu,u[1]/lu); v=(v[0]/lv,v[1]/lv)
        ang=math.acos(max(-1,min(1,u[0]*v[0]+u[1]*v[1]))); t=r/math.tan(ang/2) if r else 0
        sweep=1 if u[0]*v[1]-u[1]*v[0]<0 else 0
        o.append(f"{'L' if i else 'M'}{x+u[0]*t:.1f},{y+u[1]*t:.1f} A{r},{r} 0 0 {sweep} {x+v[0]*t:.1f},{y+v[1]*t:.1f}")
    return ' '.join(o)+' Z'
T={
 'daylight':dict(bg=[(0,'#4E9DF7'),(.48,'#A5D0FF'),(.8,'#FFE3BF'),(1,'#FFC58A')],glow=('#FFF3DF',.55),sh='#173A78',so=.45,
   paper=[(0,'#FFFFFF'),(1,'#EDF2FA')],side=[(0,'#F3F7FC'),(1,'#CFDCEF')],lin=[(0,'#E6F0FD'),(1,'#9DBBE6')],edge=1,le=1,s=BL,rim=('#fff',.75,'#9a5a1a',.25)),
 'dusk':dict(bg=[(0,'#0C241B'),(.5,'#1D4535'),(.8,'#8A6C35'),(1,'#E09A45')],glow=('#FFB454',.3),sh='#020A06',so=.6,
   paper=[(0,'#5A9C7E'),(1,'#377058')],side=[(0,'#41806A'),(1,'#22503F')],lin=[(0,'#2F6450'),(1,'#12301F')],edge=.45,le=.42,s=('#FFD08A','#FFB454','#E0861C','#7E4304','#FFF6E2'),rim=('#CFF0DF',.45,'#000',.3)),
 'night':dict(bg=[(0,'#0A0B10'),(.5,'#171C2B'),(1,'#3D5690')],glow=('#64A6FF',.3),sh='#000000',so=.65,
   paper=[(0,'#6A6F7C'),(1,'#454954')],side=[(0,'#545863'),(1,'#2F323A')],lin=[(0,'#3D4250'),(1,'#191B22')],edge=.42,le=.4,s=('#A9CEFF','#64A6FF','#2E72D6','#0B2F6B','#F2F8FF'),rim=('#fff',.4,'#000',.3)),
 'overcast':dict(bg=[(0,'#75899A'),(.55,'#A4B4C0'),(1,'#D3DCE3')],glow=('#FFFFFF',.4),sh='#1B3340',so=.45,
   paper=[(0,'#FFFFFF'),(1,'#E3E9EE')],side=[(0,'#ECF1F4'),(1,'#C3CFD8')],lin=[(0,'#DCE5EB'),(1,'#93A6B4')],edge=.95,le=.9,s=('#3B95A8','#15606F','#0B4552','#03232B','#D5F3F9'),rim=('#fff',.65,'#34495a',.3)),
}
def icon(t,small=False):
    c=T[t];sh=c['sh'];so=c['so']
    x,X,y,Y=(100,924,496,896) if not small else (70,954,500,930)
    apex=104 if not small else 60; r=84; v,vr=(712,210) if not small else (751,244)
    ro,ri=(216,103) if not small else (250,108); cy=476 if not small else 470
    bk=poly([(512,apex,92),(X,y,60),(X,Y,r),(x,Y,r),(x,y,60)])
    s=poly([(x,y,26),(512,v,vr),(X,y,26),(X,Y,r),(x,Y,r)])
    p=poly([(512,v-124,72),(X+70,Y+16,0),(x-70,Y+16,0)])
    defs=(sdefs(c['s'])+blur('b60',60)+lg('bg',c['bg'])+lg('paper',c['paper'])+lg('side',c['side'])+lg('lin',c['lin'])
      +lg('fe',[(0,'#fff',c['edge']),(1,'#fff',c['edge']*.3)])+lg('le',[(0,'#fff',c['le']),(1,'#fff',c['le']*.4)])
      +f'<clipPath id="bk"><path d="{bk}"/></clipPath><clipPath id="sd"><path d="{s}"/></clipPath>')
    ew=6 if not small else 12
    b=R+f'<ellipse cx="512" cy="1010" rx="620" ry="300" fill="{c["glow"][0]}" opacity="{c["glow"][1]}" filter="url(#b60)"/>'
    b+=shd(bk,sh,so*.9,46,'b38')+shd(bk,sh,so*.7,10,'b10')+f'<path d="{bk}" fill="url(#lin)"/><g clip-path="url(#bk)"><path d="{bk}" fill="none" stroke="url(#le)" stroke-width="{ew*2.4:.0f}"/></g>'
    b+=ring(512,cy,ro,ri,c['s'],sh,so,spec=not small,drop=.5)
    b+=f'<g clip-path="url(#bk)">'+shd(s,sh,so,-12,'b16')+shd(s,sh,so*.7,-3,'b6')+f'</g><path d="{s}" fill="url(#side)"/><g clip-path="url(#sd)">'
    b+=shd(p,sh,so*.6,-8,'b16')+f'<path d="{p}" fill="url(#paper)"/><path d="{p}" fill="none" stroke="url(#fe)" stroke-width="{ew}"/>'
    b+=f'<path d="{s}" fill="none" stroke="url(#fe)" stroke-width="{ew*1.8:.0f}"/></g>'
    return wrap(defs,b,c['rim'])
for t in T:
    open(f'orlo-{t}.svg','w').write(icon(t)); open(f'orlo-{t}-small.svg','w').write(icon(t,True))
