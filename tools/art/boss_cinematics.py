"""Blender Cycles 4.5.9. Run like skill_cinematics.py; no external art or credits."""
import skill_cinematics as fx
from math import pi, tau, cos, sin
from mathutils import Vector
import random

from skill_cinematics import axis, sat, ease, WHITE, RED, ICE, MINT, MAGENTA, GOLD, VIOLET, ZERO, burst, scale

# The telegraph ends at frame 10. Circular strikes have radius 4 in the 16 x 9 camera.
def seal(m, t, col):
    q = sat(t / .42)
    for j in range(3):
        r = 3.55 - j * .41
        m.arc(ZERO, r, .055, scale(col,.5 + q), 0, t*(j+1))
        for i in range(6):
            a = i*tau/6 + (t if j%2 else -t)
            m.blade(axis(a,r),axis(a+tau/3,r),.038,col)
    m.star(ZERO, .14 + q*q*1.6, WHITE, -t*4)

def venom(m,t):
    col = (.33,1.22,.014)
    r = random.Random(28)
    p = sat((t-.42)/.58)
    if not p:
        m.ball(Vector((0,3.7*(1-t/.42),0)), .15+t*1.6, col)
        for i in range(3):
            m.arc(ZERO, 1+t*5, .08, col, 1.3, t*10+i*tau/3)
    else:
        m.arc(ZERO, 3.8*ease(p*2), .28*(1-p), col)
        for i in range(26):
            a = tau*i/26
            pos = axis(a, ease(p*1.9)*r.uniform(1.6,3.9),r.uniform(-1,1))
            m.blade(pos*.28,pos,.21*(1-p),MINT if i%3==0 else col,6,.75)
            m.ball(pos,.24*(1-p)+.02,col,8)
        burst(m,ZERO,p,4.3,MINT,76,1.5)

def quake(m,t):
    r = random.Random(110)
    p = sat((t-.42)/.58)
    for i in range(26):
        x = i*.57-7.1
        a = Vector((x,-1.75,0))
        b = Vector((x+.7,-1.75+r.uniform(-.35,.35),0))
        m.blade(a,b,.12,GOLD)
        top = Vector((x+r.uniform(-.85,.85),-1.8+r.uniform(2.8,6.2)*ease(p*3),r.uniform(-.7,.7)))
        m.blade(a,top,.58,RED if i%3 else GOLD,6,.18,i)
        m.blade(a,top,.25,GOLD,5,.33,i)
        m.blade(top,top+Vector((0,.42*p,0)),.08,WHITE)
    for x in [-5,0,5]:
        burst(m,Vector((x,-.85,0)),p,3.9,GOLD,64,1.1,seed=x+8)

def eclipse(m,t):
    col = (.54,.075,1.8)
    p = sat((t-.42)/.58)
    for i in range(3):
        m.arc(Vector((0,3.3-i*.26,0)),1.45+i*.36,.09,col,1.15,t*.3)
    y = 3.15-7.4*sat((t-.24)/.2)
    for i in range(16):
        a = tau*i/16 + t*6
        x = cos(a)*(1.4 if i%2 else .44)
        m.blade(Vector((x,4.4,sin(a))),Vector((x*.67,y,0)),.28,col if i%2 else MAGENTA,6,.72)
    m.blade(Vector((0,4,0)),Vector((0,y,0)),.36,WHITE)
    burst(m,Vector((0,-1,0)),p,3,MAGENTA,88)
    if p: m.arc(Vector((0,-1,0)),3.9*ease(p*2),.15,col,1.29)

def shatter(m,t):
    p = sat((t-.42)/.58)
    if not p:
        seal(m,t,ICE)
    else:
        for j in range(3):
            r = .1+3.8*ease(p*1.6)*(1-j*.12)
            m.arc(ZERO,r,.14-j*.035,ICE if j else WHITE, rot=t)
        for i in range(24):
            a = i*tau/24 + t*.4
            m.blade(axis(a,1.7*ease(p*3)),axis(a,4*ease(p*3)),.33*(1-p),MINT if i%3 else ICE,5,.6,t*5)
        burst(m,ZERO,p,4,ICE,100)

def cleave(m,t):
    p = sat((t-.42)/.58)
    x = -6.5+13*sat((t-.22)/.4)
    for i in range(4):
        m.arc(Vector((x-3.2,i*.2-.35,0)),3.4,.39-i*.08,WHITE if i==0 else GOLD,0,0,-1.23,2.46)
    for i in range(12):
        y = sin(i*8)*1.6
        m.blade(Vector((-7.5,y,0)),Vector((x,y*.3,.12)),.09,RED if i%3 else GOLD)
    burst(m,ZERO,p,4.5,GOLD,116,1.3)

def amethyst(m,t):
    fx.drake(m,t)
    p = sat((t-.29)*1.69/.52)
    for i in range(18):
        a = (i/17-.5)*pi/6
        tip = Vector((-5.7,0,0))+axis(a,12*p)
        m.blade(tip-axis(a,1.8*p),tip,.135*p,VIOLET if i%2 else WHITE,5,.55,t*7)

if __name__ == '__main__':
    fx.RED, fx.GOLD = VIOLET, MAGENTA
    fx.EFFECTS = dict(venom=venom, quake=quake, eclipse=eclipse, shatter=shatter, cleave=cleave, amethyst=amethyst)
    fx.render()
