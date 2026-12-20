"""Blender 4.5 LTS Cycles • 大技ごとに立体モデルを組み、発光素材を加算用WebPに出力。
py -3.11 -m pip install bpy==4.5.9 "numpy<2" pillow
py -3.11 tools/art/skill_cinematics.py --out public/fields/skills
--only drake wolf で個別に作り直せる。 --still 13 は確認用。スクリプトが原本。
"""
import argparse
import random
import tempfile
from math import sin, cos, pi, sqrt, exp, atan2, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageChops, ImageFilter

FRAMES, W, H = 24, 448, 252
WHITE = (2.6, 2.4, 2.05)
GOLD = (1.8, .55, .065)
RED = (1.25, .024, .006)
MAGENTA = (1.18, .025, .29)
MINT = (.024, 1.2, .74)
ICE = (.018, .54, 1.5)
VIOLET = (.375, .042, 1.26)
DARK = (.004, .002, .018)
ZERO = Vector((0, 0, 0))
EYE = Vector((0, 0, 24))


def sat(n):
    return max(0., min(1., n))


def ease(n):
    return 1 - (1 - sat(n))**3


def scale(color, k):
    return tuple(x * k for x in color)


def mix(c1, c2, k):
    return tuple(a + (b-a) * k for a, b in zip(c1, c2))


def axis(a, r=1, d=0):
    return Vector((r*cos(a), r*sin(a), d))


def camera_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 2
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 0
    s.render.threads_mode = 'FIXED'
    s.render.threads = 5
    s.render.resolution_x, s.render.resolution_y = W*2, H*2
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGB'
    s.render.image_settings.compression = 2
    s.view_settings.view_transform = 'Standard'
    s.render.film_transparent = False
    s.world = bpy.data.worlds.new('Night')
    s.world.color = (0, 0, 0)
    bpy.ops.object.camera_add(location=EYE)
    s.camera = bpy.context.object
    s.camera.data.lens = 54  # 16 × 9 at depth 0. +Z points at the camera
    mat = bpy.data.materials.new('Aurora')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'radiance'
    emitter = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(attr.outputs['Color'], emitter.inputs['Color'])
    nt.links.new(emitter.outputs[0], nt.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return s, mat


class Model:
    def __init__(self):
        self.points, self.faces, self.colors = [], [], []

    def face(self, color, *points):
        start = len(self.points)
        self.points.extend(points)
        self.faces.append(tuple(range(start, len(self.points))))
        self.colors.extend([*color, 1.] * len(points))

    def strip(self, edges, color):
        for i, ((a, b), (c, d)) in enumerate(zip(edges, edges[1:])):
            self.face(color((i+.5)/(len(edges)-1)) if callable(color) else color, a, b, d, c)

    def arc(self, pos, r, width, col, tilt=0, rot=0, start=0, length=tau, n=84):
        # Inclined torus bands rotating through depth, with optional tapered tips.
        edges = []
        for i in range(n+1):
            u = i/n
            a = start + length*u
            basis = axis(rot)*cos(a) + axis(rot+pi/2)*(sin(a)*cos(tilt))
            basis.z = sin(a)*sin(tilt)
            w = width*(1 if length == tau else sin(pi*u)**.55)
            edges.append((pos+basis*(r-w/2), pos+basis*(r+w/2)))
        self.strip(edges, col)

    def blade(self, a, b, w, color, facets=5, shoulder=.32, spin=0):
        # Two pyramids with a common equator. Facets catch the key and a cool rim.
        if w <= .0001 or (b-a).length < .0001:
            return
        along = (b-a).normalized()
        x = along.orthogonal().normalized()
        y = along.cross(x)
        center = a.lerp(b, shoulder)
        pts = [center + w*(x*cos(tau*i/facets+spin)+y*sin(tau*i/facets+spin)) for i in range(facets)]
        for i, (p, q) in enumerate(zip(pts, pts[1:]+pts[:1])):
            normal = ((p+q)/2-center).normalized()
            gloss = max(0, normal.dot(Vector((-.55,.66,.51))))**5
            k = .18 + .5*abs(normal.y) + gloss*.5 + .24*cos(i*3)**2
            self.face(mix(scale(color,k), WHITE, .52*gloss), p, q, b)
            self.face(scale(color, k*.34), a, q, p)

    def star(self, p, r, color, rot=0):
        for i in range(4):
            n = axis(rot + pi*i/2, r*(1 if i%2 else .68))
            w = axis(rot + pi*(i+1)/2, r*.13)
            self.face(color, p-w, p+n, p+w)
            self.face(WHITE, p-w*.39, p+n*.84, p+w*.39)

    def ball(self, p, r, color, n=20, aspect=1):
        # A faceted sphere with a limb light.
        for j in range(9):
            edges = []
            for i in range(n+1):
                a = tau*i/n
                def vertex(k):
                    q = (k/9-.5)*pi
                    return p+Vector((r*cos(q)*cos(a), r*aspect*sin(q), r*cos(q)*sin(a)))
                edges.append((vertex(j), vertex(j+1)))
            self.strip(edges, lambda u: scale(color, .27+.61*sin(u*tau+.6)**2+.22*j/9))

    def mesh(self, scene, mat, name):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.points, [], self.faces)
        attr = data.color_attributes.new('radiance','FLOAT_COLOR','POINT')
        attr.data.foreach_set('color', self.colors)
        data.materials.append(mat)
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        return obj


def burst(m, center, t, radius, col, count=126, fall=0, seed=9):
    if t <= 0:
        return
    rng = random.Random(seed)
    for i in range(count):
        a = i * 2.399963
        z = 1 - 2*(i+.5)/count
        direction = axis(a, sqrt(1-z*z), z)
        tt = sat(t*rng.uniform(.74, 1.25))
        length = radius*rng.uniform(.56, 1.05)
        tip = center + direction*(length*(1-exp(-tt*4.1)))
        tip.y -= fall*tt*tt
        tail = tip - direction*(length*.17*(1-tt)**1.2)
        tail.y += fall*.14*tt*tt
        c = WHITE if i%6 == 0 else col
        width = rng.uniform(.014,.052)*(1-tt)**.55
        m.blade(tail, tip, width, c, 3, .87)
        if i%11 == 0:
            m.star(tip, width*6, col)


def drake(m, t):
    # 16×9画角。口を (-5.7, 0) に置き、遠端は半径12・全角30度の円弧にする。
    # heroSpecial.ts と同じ発動時刻、0.52秒で炎の先端を最大射程まで進める。
    rng = random.Random(132)
    origin = Vector((-5.7, 0, 0))
    half_angle = pi/12
    p = sat((t-.29)*1.69/.52)
    for i in range(4):
        a = i*pi/2+7*t
        m.arc(origin, .26+1.25*(1-ease(t/.32))+.46*p, .1, GOLD, .4, a, a, 1.4, 25)
    m.star(origin, .4+1.4*sin(pi*sat(t/.53)), GOLD)
    if p <= 0:
        return
    reach = 12*p
    # 立体の渦の帯。放射角を基準にし、縁では炎を円弧に沿って切りそろえる。
    for i in range(64):
        phase = rng.uniform(0,tau)
        speed = rng.uniform(13,24)
        thick = rng.uniform(.035,.103)
        radius = rng.uniform(.31,.95) if i<51 else rng.uniform(.01,.29)
        col = [RED, (1.45,.088,.005), GOLD, (1.7,.93,.25)][i//16]
        strip = []
        for k in range(46):
            u = k/45
            x = reach*u
            theta = phase+1.28*x+.38*sin(3*x-12*t+phase)-speed*t
            a = radius*cos(theta)
            z = (.15+.15*x)*radius*sin(theta)
            w = thick*(.86+.3*sin(2.5*x-34*t+phase))*(1-u**13)
            def pt(f):
                angle = max(-1,min(1,f))*half_angle
                # 奥行きによる投影のずれを相殺し、炎の先端の半径を合わせる。
                point = origin + axis(angle,x) + Vector((0,.08*cos(theta),0))
                return Vector((point.x*(1-z/24),point.y*(1-z/24),z))
            strip.append((pt(a-w),pt(a+w)))
        m.strip(strip, lambda q: scale(col, .58+.41*sin(phase+q*23-speed*t)))
    for i in range(4):
        q = (t*2.5-i*.25)%1
        if q > p or q < .02:
            continue
        m.arc(origin, q*12, .034+.055*q, GOLD, 0, 0, -half_angle*.97, half_angle*1.94, 38)
    for i in range(195):
        q = (t*1.8+rng.random())%1
        a = rng.uniform(-half_angle,half_angle)
        tip = origin+axis(a,reach*q)
        m.blade(tip-axis(a,min(reach*q,q*.84)),tip,rng.uniform(.009,.058),GOLD if i%2 else RED,3,.76)

def wolf(m, t):
    # 口上、氷晶の雨を3波、砕けた氷の余韻。1波 0.23秒（HAIL.interval）。
    rng = random.Random(324)
    core = Vector((0, 2.52, -1.5))
    p = ease((t+.02)/.24)
    cold = (.12, 1.15, 1.76)
    for i in range(6):
        a = tau*i/6+.63*t+pi/2
        n = axis(a)
        tip = core + n*1.94*p
        m.blade(core, tip, .125*p, ICE, 6, .42, 2*t)
        m.star(tip, .17*p, WHITE)
        for sign in (-1, 1):
            for k in (1,2):
                start = core+n*.61*k*p
                m.blade(start, start+axis(a+sign*.91)*p*(.76-k*.10), .085*p, cold, 5, .26, 2*t)
            m.blade(core+n*.6*p, core+axis(a+sign*pi/6)*1.03*p, .05, WHITE)
    m.arc(core,1.7*p,.032,ICE,.22,t)
    for k in range(3):
        arrival = .27 + (k+1)*.23/1.73
        wave = (t-arrival)/.17
        if -.08 < wave < 1:
            q = ease(wave+.08)
            m.arc(Vector((0,-.36,-.8)), 6.45*q, .14*(1-q), cold, 1.14)
        for i in range(74):
            x = rng.uniform(-6.42,6.42)
            z = rng.uniform(-3,3)
            y = rng.uniform(-1.9,1.55) * sqrt(1-(x/6.5)**2) - .38
            s = rng.uniform(.085,.29)
            u = (t-arrival+rng.uniform(-.038,.042))/.217
            # 自由落下。大小の雹を少しずつずらし、尾と砕けた破片まで立体で作る。
            lean = rng.uniform(-.11,.045) - .08
            col = (cold,ICE,(.12,.24,1.34),(.46,1.11,1.77))[i%4]
            ground = Vector((x,y,z))
            if -1 < u < 0:
                d = 7.7 * (1-(1+u)**2)
                pos = ground + Vector((-lean*d,d,0))
                n = Vector((-lean,1,.11))
                # 上端に四角い切れ目が見えないよう、画角内で尾を伸ばす。
                space = max(0, 4.24*(1-(z+.32)/EYE.z)-pos.y)
                emerge = ease(space/1.42)
                s *= emerge
                col = scale(col, emerge)
                m.blade(pos-n*s, pos+n*(1.6*s), s, col, 6,.41, i+u*4)
                m.blade(pos, pos+n*min(space, .58+s*5), s*.42, col, 4, .05)
                m.blade(pos-n*s, pos+n*s, .43*s, scale(WHITE, emerge))
            elif 0 <= u < .81:
                r = u/.81
                for j in range(3):
                    a = .18+j*1.31+.37*sin(i)
                    frag = ground + axis(a)*r*(1.15+s*5)-Vector((0,r*r*2,0))
                    m.blade(frag, frag+axis(a+r*6)*s*2, s*.55*(1-r), col)
                if r < .43:
                    m.star(ground, s*2*(1-r*2), WHITE)
    # 雹の終わりに残る冷気の渦。
    for i in range(5):
        u = sat((t-.26-i*.08)*2.18)
        m.arc(Vector((0,-.64+u*1.28,0)), 6.55*u, .10*(1-u), cold, 1.12, .09*cos(5*t), t*9+i, 3.8)


EFFECTS = {'drake': drake, 'wolf': wolf}


def moon(m,t):
    # A spherical vermilion moon splits along an inclined sword path.
    rng = random.Random(82)
    slant = .24
    x, y = axis(slant), axis(slant+pi/2)
    k = ease(t/.28)
    split = ease((t-.32)/.61)
    for side in (-1,1):
        center = y*(side*.87*split)+x*(-side*split*.72)
        for j in range(22):
            def row(index):
                lat = index/22*pi/2
                return center + 2.66*k*(x*(cos(lat)*sin(a)) + y*(sin(lat)*side) + Vector((0,0,cos(lat)*cos(a))))
            for i in range(60):
                a = (i/60-.5)*pi
                p,q = row(j),row(j+1)
                a += pi/60
                v,w = row(j),row(j+1)
                shade = .09 + .45*(i/60)**1.8 + rng.random()*.044
                if i in (0,59) or j==21:
                    shade = 1.65
                m.face(scale(RED,shade),p,q,w,v)
        m.arc(center,2.85*k,.044,MAGENTA,0,slant,0 if side==1 else pi,pi)
    for i in range(28):
        start = Vector((rng.uniform(-9,6)+1.8*t,rng.uniform(-4,4),3.1))
        m.blade(start,start+Vector((rng.uniform(.5,4),.07,0)),.055,VIOLET,4,.6)
    sweep = ease((t-.28)/.17)
    if sweep:
        for i in range(4):
            a,b = x.copy()*-9,x.copy()*(18*sweep-9)
            a.z=b.z=3.4+i*.03
            r = (.45-i*.093)*(1-sat((t-.46)/.62))**1.9
            m.face([MAGENTA, RED, GOLD, WHITE][i],a,(a+b)*.5+y*r,b,(a+b)*.5-y*r)
        m.star(b,.64,WHITE)
    burst(m,Vector((0,0,3.3)),(t-.33)*1.65,8,MAGENTA,146,2.4)
    burst(m,Vector((0,0,3.6)),(t-.74)*3.9,6,GOLD,120,1.1)


def flower(m,t):
    # Three independent whorls of ribbed, cupped petals unfold around the golden stamens.
    for layer,n in enumerate((14,11,8)):
        k = ease((t-.085*layer)/.75)
        for i in range(n):
            theta = i*tau/n+layer*.33+t*.41
            out, across = axis(theta),axis(theta+pi/2)
            length = (4.05-layer*.88)*(.25+.75*k)
            for side in [-1,1]:
                for j in range(4):
                    edges = []
                    for h in range(17):
                        u = h/16
                        def pt(index):
                            w = index/4
                            depth = .23*layer+sin(pi*u)*(.54+.25*w*w)+u*(1-k)*2.8
                            depth -= .32*u*u
                            pos = out*(length*u)+across*(.27*length*sin(pi*u**1.35)**.73*w*side)
                            pos.z = depth+.07*sin(theta)*u
                            pos.y *= .87
                            return pos
                        edges.append((pt(j),pt(j+1)))
                    def tone(u):
                        col = mix((.45,.005,.067),(.91,.092,.39),u)
                        if j==3:
                            col = mix(col,(1.1,.48,.66),.6*u)
                        return scale(col,(.22+.06*layer)*(.7+.5*abs(sin(6*u+.35*j))))
                    m.strip(edges,tone)
    for i in range(60):
        arm = axis(i*2.4, .76*sqrt((i+1)/60)*ease(t*2.2), .58)
        center = Vector((0,0,1.35))
        m.blade(center,center+arm,.03,GOLD)
        m.star(center+arm,.072,WHITE)
    for i in range(44):
        a = i*2.4+t*1.8
        k = (i*.617+t*.68)%1
        pos = axis(a, 1.7+5.9*k, sin(i)*2.7)
        m.blade(pos, pos+axis(a+1.4,.62,cos(a)*.45), .12, MAGENTA if i%2 else GOLD, 5,.42, t*8)
    burst(m,Vector((0,0,2)),(t-.52)*1.65,7,GOLD,164,.8)


def night(m,t):
    # Multi-break willow shells: separate ignition times, spherical drag, gravity and sparks.
    for seed,(x,y,z,r,start,col) in enumerate([
        (-4.9,1.6,-2,3.58,.22,MAGENTA),(4.6,1.18,-2,3.8,.29,ICE),
        (0,1.0,1,3.74,.38,GOLD),(-3.1,-1,.5,2,.57,MINT),(3,-.55,.8,2.6,.65,RED),
    ]):
        k = (t-start)*1.54
        if k<0:
            p = sat(t/start)
            tip = Vector((x*p,-5+(y+5)*p*(1.6-.6*p),z))
            m.blade(tip-Vector((x*.08,1.9,0)),tip,.052,GOLD,4,.8)
            m.star(tip,.23,WHITE)
            continue
        base = Vector((x,y,z))
        for i in range(132):
            zz = 1-2*(i+.5)/132
            direction = axis(i*2.39996,sqrt(1-zz**2),zz)
            def point(u):
                return base+direction*(r*(1-exp(-5*u))) - Vector((0,5.2*u*u,0))
            arc = []
            for j in range(6):
                u = k*(.33+.67*j/5)
                p = point(u)
                w = direction.cross(EYE).normalized()*.041*(1-.71*k)
                arc.append((p-w,p+w))
            m.strip(arc,lambda u: scale(col,(.014+1.12*u**2)*sat(1.27-k*1.34)))
            if i%7 == 0:
                m.star(point(k),.115*sat(1.1-k),GOLD)
        burst(m,base,k*1.6,r*.87,WHITE,108,1.55,seed)


EFFECTS.update({'moon': moon, 'flower': flower, 'night': night})


def flare(m,t):
    # Rare: short rising cut, followed by one blade of sunlight.
    q = ease((t-.06)/.44)
    for i in range(6):
        a = -.32+sin(i*4)*.12
        m.arc(Vector((-.7,1.5,0)),3+i*.3,.15 if i==0 else .051,GOLD if i else WHITE,
              1.1+i*.021,.27,pi-.3+i*.16,3.54*q)
    m.star(ZERO,.32+1.33*sin(t*pi),GOLD,.25)
    burst(m,ZERO,t-.29,5.5,GOLD,74)


def prism(m,t):
    # Super Rare: twelve rotating amethyst lances open out into a shock front.
    k = ease(t/.42)
    p = ease((t-.41)/.58)
    for i in range(12):
        a = i*tau/12+.71*k+.53*p
        start = axis(a,.78*k+1.85*p)
        end = axis(a,(2.15+1.35*(i%2))*k+4.1*p,1.35*cos(a*3+t*5))
        m.blade(start,end,.4*(1-p*.56),VIOLET if i%2 else MAGENTA,6,.47,4*t)
        m.star(end,.16,WHITE)
    for i in range(3):
        m.arc(ZERO,2.6*k+p*(3+i),.054,VIOLET,i*.55,t*3)
    burst(m,ZERO,(t-.33)*1.58,8,(.64,.34,1.6))


def spear(m,t):
    q = sat(t/.46)**2
    shaft = Vector((-.38,.925,0))
    tip = Vector((0,-1.84,0))+shaft*10*(1-q)
    m.blade(tip,tip+shaft*4,.51,ICE,6,.64,11*t)
    m.blade(tip+shaft*2,tip+shaft*13,.124,WHITE,6,.14)
    for sign in [-1,1]:
        m.blade(tip+shaft*3.76,tip+shaft*2.18+axis(.39,sign*.88),.21,GOLD)
    if q<.3:
        return
    for i in range(16):
        rng = random.Random(i+21*int(t*12))
        p = tip
        end = Vector((rng.uniform(-9,9),6,rng.uniform(-4,2)))
        for j in range(1,21):
            b = tip.lerp(end,j/20)+Vector((rng.uniform(-.47,.47),rng.uniform(-.19,.19),0))
            m.blade(p,b,.094 if i<5 else .045,ICE if i%3 else VIOLET,3,.35)
            if i<5:
                m.blade(p,b,.026,WHITE,4,.5)
            if j%5 == 0:
                m.blade(b,b+Vector(((-1)**i*1.26,.69,.67)),.034,ICE)
            p = b
    m.arc(tip,9*ease((t-.44)*1.8),.15,ICE,1.26)
    burst(m,tip,(t-.45)*1.9,8,ICE)


def stars(m,t):
    # Armillary star gate, tilted orbital paths and a six-point nova.
    k = ease(t/.46)
    m.ball(ZERO,.84*k,(.14,.09,.8))
    for i in range(5):
        rot = i*.86+t*(.55+i*.16)
        r = (2+i*.64)*k
        tilt = .46+i*.19
        m.arc(ZERO,r,.064 if i%2 else .032,GOLD if i%2 else ICE,tilt,rot)
        a = t*6.7+2*i
        loc = (axis(rot)*cos(a)+axis(rot+pi/2)*sin(a)*cos(tilt))*r
        loc.z = sin(a)*r*sin(tilt)
        m.ball(loc,.16+.063*i,GOLD if i%2 else VIOLET)
        m.star(loc+Vector((0,0,.38)),.57,WHITE)
    for i in range(6):
        a = i*pi/3+.1+t*.48
        m.blade(axis(a,.33,1.1),axis(a,2.5*k,1.25),.26,GOLD,5,.16)
    for i in range(100):
        p = axis(i*2.4,(2+i%32*.18),8*t-6+i%3)
        m.star(p,.088*(1+sin(22*t+4*i)),GOLD if i%3 else ICE)
    burst(m,ZERO,(t-.45)*2.15,9,VIOLET)


EFFECTS.update({'flare': flare, 'prism': prism, 'spear': spear, 'stars': stars})


def curtain(m,t):
    # Crossed brass control bars raise marionettes as the pleated proscenium draws back.
    p = ease((t-.09)/.62)
    for sign in (-1,1):
        for i in range(18):
            def fold(j, u):
                a = j*.69
                return Vector((sign*(.34*j+5*p*sin(u*2.6)),5-10*u+.28*cos(a),cos(a)+.24*sin(5*t+2*u)))
            for h in range(12):
                m.face(scale(MAGENTA,.06*(1.05+cos(i*.69))),fold(i,h/12),fold(i+1,h/12),fold(i+1,(h+1)/12),fold(i,(h+1)/12))
            m.star(fold(i,.79),.14,GOLD)
        pos = Vector((0,3.14,2.1))
        off = Vector((2.2,sign*.54*sin(t*6),sign*1.46))
        m.blade(pos-off,pos+off,.24,GOLD,4,.5)
    for i in range(-3,4):
        origin = Vector((i*.54,3.12,1.9))
        joint = Vector((i*1.21,-5+4.25*p+.36*sin(t*9+i*2),1.15*sin(i)))
        m.blade(origin,joint,.031,GOLD,4,.45)
        m.ball(joint,.17,GOLD)
        m.blade(joint,joint+Vector((0,-1,0)),.38,MAGENTA)
        for s in (-1,1):
            wrist = joint+Vector((s*.44,.51*cos(i+6*t),.14*s))
            m.blade(joint+Vector((0,-.31,0)),wrist,.09,GOLD)
            m.blade(origin,wrist,.018,MAGENTA)
            foot = joint+Vector((s*.36,-1.61,-.17*s))
            m.blade(joint+Vector((0,-.89,0)),foot,.094,MAGENTA)
    burst(m,ZERO,(t-.43)*1.67,8.4,GOLD,105,4)


def lyre(m,t):
    # Plucked strings vibrate at separate frequencies. A spiral stave carries the encore.
    k = ease(t/.43)
    def staff(x,j):
        return Vector((x,1.27*sin(x*.61-t*5)+j*.19,2.4*cos(x*.61-t*5)))
    for j in range(-2,3):
        e = []
        for i in range(104):
            p = staff((i/103*18-9)*k,j)
            e.append((p,p+Vector((0,.026,0))))
        m.strip(e,MINT)
    for i in range(14):
        p = staff(((i*1.31+t*5)%18-9)*k,i%4-2)
        end = p+Vector((.07,.81,0))
        m.ball(p,.14,GOLD,9,.71)
        m.blade(p,end,.046,GOLD)
        m.blade(end,end+Vector((.32,-.29,.16)),.1,GOLD)
    for j in range(-4,5):
        arc = []
        for i in range(31):
            x = j*.27+.095*sin(i*pi/30)*sin(t*40+j)
            a = Vector((x,(-1.56+3.72*i/30)*k,2.07))
            arc.append((a,a+Vector((.037,0,0))))
        m.strip(arc,GOLD if j%2 else WHITE)
    for sign in [-1,1]:
        points = []
        for i in range(50):
            u = i/49
            p = Vector((sign*k*(1.76*sin(u*2.36)+.46*sin(6*u)),k*(-2.12+u*4.92),1.98))
            points.append((p,p+Vector((sign*.26,0,.095))))
        m.strip(points,lambda q: mix(GOLD,MINT,q))
        m.star(points[-1][0],.44,WHITE)
    m.blade(Vector((-1.37,2.17*k,2)),Vector((1.37,2.17*k,2)),.14,GOLD)
    burst(m,ZERO,(t-.4)*1.45,7,MINT,165)


def tome(m,t):
    # Individual pages turn about a spine. Glowing lines lift off as a spell.
    k = ease(t/.43)
    for i in range(19):
        theta = pi*sat((t*1.54-i*.045)*2.8)
        def corner(u,v):
            return Vector((3.36*u*cos(theta),-1.26+v*3.35+sin(pi*u)*.31+u*sin(theta)*1.53,
                           3.36*u*sin(theta)-i*.043-.26*v))
        for j in range(10):
            u = j/10
            m.face(scale(ICE,.053 if i%2 else .17),corner(u,0),corner(u+.1,0),corner(u+.1,1),corner(u,1))
        m.blade(corner(1,0),corner(1,1),.07,GOLD)
        m.blade(corner(0,1),corner(1,1),.09,ICE)
        for j in range(1,9):
            offset = Vector((0,0,.03))
            m.blade(corner(.15,j/10)+offset,corner(.84-.17*(j%3),j/10)+offset,.029,WHITE)
    for i in range(29):
        a = i*tau/29+t*2.1
        p = Vector((cos(a)*5*k,2*sin(a)+.45,3.3*sin(a)))
        m.star(p,.26,ICE,a)
        m.blade(p,p+Vector((0,.72,0)),.056,VIOLET)
    m.arc(ZERO,5*k,.052,ICE,1.18)
    burst(m,ZERO,(t-.51)*1.87,7,GOLD)


def banner(m,t):
    # Standard rush: serrated cloth, spear finials, converging sunlight.
    p = ease(t/.43)
    for i in range(-3,4):
        origin = Vector((i*1.93,-4.9-abs(i)*.56-8*(1-p),.7-abs(i)*.9))
        pole = Vector((i*.47,7.72,0))
        m.blade(origin,origin+pole,.12,GOLD,5,.53)
        m.blade(origin+pole*.96,origin+pole*1.13,.28,WHITE)
        def fabric(u,v):
            wave = 5*u+1.2*v-11*t+i
            return origin+pole*(.92-.47*v)+Vector((u*(1.94-.58*sin(v*pi)),.33*u*sin(wave),.58*sin(wave)))
        for j in range(14):
            for h in range(7):
                u,v = j/14,h/7
                col = GOLD if h==0 or h==6 or j==13 or (j==5 or h==3) else RED
                m.face(scale(col,.39+.34*cos(5*u+v-11*t+i)),fabric(u,v),fabric(u+1/14,v),fabric(u+1/14,v+1/7),fabric(u,v+1/7))
    for i in range(51):
        a = i*tau/51+t*.63
        m.blade(axis(a,1.25,-4),axis(a,9*p,-3),.12 if i%2 else .044,GOLD,4,.29)
    burst(m,Vector((0,0,2)),(t-.37)*1.65,8,GOLD,175,3.5)


EFFECTS.update({'curtain': curtain, 'lyre': lyre, 'tome': tome, 'banner': banner})


def feather(m,base,end,width,color,phase):
    axis0 = end-base
    tangent = Vector((-axis0.y,axis0.x,0)).normalized()
    for s in (-1,1):
        edges = []
        for i in range(17):
            u = i/16
            pos = base + axis0*u+tangent*(sin(u*pi)*width*.77)
            pos.z += sin(u*pi)*.61
            edge = pos+tangent*(s*width*sin(u*pi)**.79*(.84+.13*sin(i*13+phase)))
            edge.z -= width
            edges.append((pos,edge))
        m.strip(edges,lambda q: scale(mix(color,WHITE,.24*q**4),(.08 if s<0 else .38)+.14*q))


def phoenix(m,t):
    k = ease((t-.06)/.49)
    heart = Vector((0,-3+4*k,1))
    for sign in (-1,1):
        for i in range(16):
            q = i/15
            start = heart+Vector((sign*(.21+q*2.28)*k,q*.68,-q*.64))
            tip = heart+Vector((sign*(.92+q*6.5)*k,-2.7+q*5.4+q*sin(8*t),sin(q*4+t*8)))
            feather(m,start,tip,.47,GOLD if i%3==0 else RED,i)
            m.star(tip,.15,GOLD)
        for j in range(5):
            end = heart+Vector((sign*(j*.41+.49*sin(t*9+j)),-5.3+.25*j,1))
            feather(m,heart,end,.34,RED if j%2 else GOLD,j)
    m.blade(heart,heart+Vector((0,1.3,.42)),.47,GOLD)
    m.blade(heart+Vector((0,1.15,.38)),heart+Vector((.74,.94,.35)),.17,WHITE)
    for i in range(58):
        u = (i*.691+t*.93)%1
        x = 7*sin(i*36+t*3)
        tip = Vector((x,-5+8*u,cos(i*12)))
        m.blade(tip-Vector((.41*sin(21*u+i),u*1.47,0)),tip,.14*(1-u),RED if i%3 else GOLD)
    burst(m,heart,(t-.48)*2,6.7,GOLD,158)


def wings(m,t):
    k = ease(t/.6)
    for side in (-1,1):
        for layer in range(3):
            for i in range(11):
                q = i/10
                start = Vector((side*(.54+q*2.65)*k,.34+q*.86,-.5+layer*.61))
                end = Vector((side*(2.25+5.14*q-layer*.98)*k,-3.35+6.42*q+layer*.52*q+.53*sin(5*t),2.5*sin(q*2.6+t*2)+layer*.31))
                feather(m,start,end,.47,[ICE,(.41,.8,1.06),GOLD][layer],i)
    m.arc(Vector((0,2.84,1)),1.56*k,.096,GOLD,1.28)
    m.arc(Vector((0,-2.75,0)),5.8*k,.075,ICE,1.36)
    m.blade(Vector((0,-3.7,2)),Vector((0,2.8,2)),.21,GOLD,4,.68)
    m.blade(Vector((-1.42,.58,2)),Vector((1.42,.58,2)),.18,WHITE,4,.5)
    for i in range(25):
        p = Vector((6.9*sin(i*21)+.71*sin(i*19+t*6),5-10*((i*.618+t*.64)%1),sin(i)*3))
        feather(m,p,p+axis(5*t+i,.91),.123,WHITE,i)
    burst(m,ZERO,(t-.44)*1.62,7,WHITE)


def skull(m,t):
    # Falling soul-meteors pour out of a skull-shaped necromantic gate.
    p = ease(t/.38)
    core = Vector((0,1.03,-1))
    m.arc(core,2.81*p,.13,VIOLET)
    m.arc(core,2.58*p,.035,MINT)
    m.ball(core,1.8*p,(.13,.014,.26))
    for i in [-2,-1,0,1,2]:
        pos = Vector((i*.36,-.3,0))
        m.blade(pos,pos+Vector((0,-1.03+.087*abs(i),.27)),.23,VIOLET,4,.4)
    for s in (-1,1):
        pos = Vector((s*.72,.92,1.34))
        m.blade(pos-axis(.36*s,.53),pos+axis(.36*s,.53),.26,MINT,5,.56)
        m.star(pos,.47,MINT)
        for j in range(3):
            x = s*(3.4+j*1.75)
            u = sat((t-.24-j*.09)/.61)
            target = Vector((x*(1-.27*u),6.1-10.6*u,1+j*.23))
            tail = target+Vector((s*1.15,5,-2))
            m.blade(target,tail,.49,VIOLET,6,.09)
            m.ball(target,.38,MINT)
            m.star(target,.73,WHITE)
            burst(m,target,(u-.76)*3.1,3.45,MINT,40)


def abyss(m,t):
    # Twin gates slide apart, spectral infantry rise in ranks from a vortex.
    k = ease((t-.18)/.51)
    for sign in (-1,1):
        for i in range(4):
            p = Vector((sign*(.07+2.87*k+i*.21),-4,-2))
            m.blade(p,p+Vector((0,8,0)),.14,VIOLET if i%2 else MAGENTA)
        eye = Vector((sign*.85,1.5,.14))
        m.blade(eye-axis(sign*.4,.77*k),eye+axis(sign*.4,.77*k),.21,MAGENTA)
        m.star(eye,.39*k,WHITE)
    for j in range(5):
        m.arc(Vector((0,-1.94,-.1)),(2.7+j*.92)*k,.14,VIOLET if j%2 else MAGENTA,1.31,.02*j,t*7+j,4.4)
    for i in range(-4,5):
        p = Vector((i*1.23,-5+4.7*ease((t-.32-abs(i)*.058)/.38)-abs(i)*.24,2.32-abs(i)*.36))
        m.blade(p-Vector((0,2,0)),p+Vector((0,.42,0)),.74,(.1,.009,.225),6,.66)
        m.blade(p,p+Vector((0,1.05,0)),.46,VIOLET)
        for s in (-1,1):
            eye = p+Vector((.16*s,.42,.53))
            m.star(eye,.14,MAGENTA)
            m.blade(p+Vector((.42*s,.06,-.21)),p+Vector((.71*s,1.41,-.16)),.15,VIOLET)
    burst(m,ZERO,(t-.47)*1.87,8,MAGENTA,130)


EFFECTS.update({'phoenix': phoenix, 'wings': wings, 'skull': skull, 'abyss': abyss})


def transparent(frame):
    # 加算だけに頼らず、Canvasでも背後の地形が透けるよう光量をアルファに分ける。
    rgb = np.asarray(frame, dtype=np.float32)
    alpha = rgb.max(axis=2, keepdims=True)
    alpha[alpha < 5] = 0
    straight = np.minimum(255, rgb*255/np.maximum(1, alpha))
    return Image.fromarray(np.concatenate((straight, alpha), axis=2).astype('uint8'))


def render():
    parser = argparse.ArgumentParser()
    parser.add_argument('--only', nargs='+', choices=EFFECTS, default=list(EFFECTS))
    parser.add_argument('--out', type=Path, default=Path('public/fields/skills'))
    parser.add_argument('--still', type=int)
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    scene, mat = camera_scene()
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = str(Path(tmp)/'frame.png')
        for name in args.only:
            atlas = Image.new('RGBA', (W*6,H*4))
            for i in range(FRAMES) if args.still is None else [args.still]:
                model = Model()
                EFFECTS[name](model,(i+.5)/FRAMES)
                obj = model.mesh(scene, mat, name)
                bpy.ops.render.render(write_still=True)
                data = obj.data
                bpy.data.objects.remove(obj,do_unlink=True)
                bpy.data.meshes.remove(data)
                # 加算合成用。Cyclesの発光パスから近・中・遠の光を焼き込む。
                with Image.open(scene.render.filepath) as source:
                    frame = source.convert('RGB').resize((W,H), Image.Resampling.LANCZOS)
                glow = frame.point(lambda n:n*.86)
                for extent, gain in ((1.8,.58),(6.8,.48),(22,.48)):
                    glow = ImageChops.add(glow, frame.filter(ImageFilter.GaussianBlur(extent)).point(lambda n:n*gain))
                if args.still is not None:
                    glow.save(args.out/(name+'.png'))
                atlas.paste(transparent(glow), ((i%6)*W,(i//6)*H))
            if args.still is None:
                # 混戦でも同時に読む枚数に比例してメモリが膨らみすぎないようにする。
                if name not in ('flare', 'prism'):
                    atlas.save(args.out/(name+'.webp'),quality=91,method=4)
                small = Image.new('RGBA',(6*256,4*144))
                for j in range(FRAMES):
                    x,y = j%6,j//6
                    rect = (x*W,y*H,(x+1)*W,(y+1)*H)
                    tile = atlas.crop(rect).resize((256,144),Image.Resampling.LANCZOS)
                    small.paste(tile,(256*x,144*y))
                small.save(args.out/(name+'-small.webp'),quality=90,method=4)
            print('finished',name,flush=True)


if __name__ == '__main__':
    render()
