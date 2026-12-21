"""Brío. Relieves de cristal de color, con detalles de porcelana."""
import bpy as b, math as m
from mathutils import Vector
from pathlib import Path
D=Path(__file__).resolve().parent
OUT=D.parent/'public'/'relieves'
OUT.mkdir(exist_ok=True)
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
s.cycles.samples=14
s.cycles.use_denoising=True
s.render.resolution_percentage=100
s.render.resolution_x=s.render.resolution_y=240
s.render.film_transparent=True
s.render.image_settings.color_mode='RGBA'
s.view_settings.view_transform='Standard'
s.world=b.data.worlds.new("Perla")
s.world.color=(.44,.52,.72)
b.ops.object.camera_add(location=(0,0,10))
s.camera=cam=b.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=2.58
for pos,power,w,h,col in [((-4,5,6),470,5,1.7,(1,.98,.97)),((4,2,4),180,1.5,4,(.85,.95,1)),((0,5,-1),450,5,1,(.85,1,1)),((-3,-3,1),100,1.5,3,(.72,.83,1))]:
 b.ops.object.light_add(type='AREA',location=pos)
 a=b.context.object
 a.data.energy=power
 a.data.shape='RECTANGLE'
 a.data.color=col
 a.data.size=w
 a.data.size_y=h
 a.rotation_euler=(-a.location).to_track_quat('-Z','Y').to_euler()
def rgb(hex):
 return tuple((int(hex[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
def glass(name,low,high):
 mat=b.data.materials.new(name)
 mat.use_nodes=True
 tree=mat.node_tree
 nodes=tree.nodes
 p=nodes.get('Principled BSDF')
 p.inputs['Roughness'].default_value=.23
 p.inputs['Coat Weight'].default_value=.38
 p.inputs['Coat Roughness'].default_value=.15
 p.inputs['Metallic'].default_value=.1
 p.inputs['Transmission Weight'].default_value=.10 if name!='white' else 0
 uv=nodes.new('ShaderNodeTexCoord');uv.location=(-980,50)
 split=nodes.new('ShaderNodeSeparateXYZ');split.location=(-750,50)
 ramp=nodes.new('ShaderNodeValToRGB');ramp.location=(-540,50)
 ramp.color_ramp.elements[0].color=rgb(low)
 ramp.color_ramp.elements[1].color=rgb(high)
 tree.links.new(uv.outputs['Generated'],split.inputs[0])
 tree.links.new(split.outputs['Y'],ramp.inputs['Fac'])
 tree.links.new(ramp.outputs[0],p.inputs['Base Color'])
 return mat
M={n:glass(n,*cols.split()) for n,cols in {
 'sky':'0650dc 24c8ff','blue':'1821bc 297bff','lilac':'5312c7 b16bff','pink':'d0065b ff7c99',
 'mango':'f44508 ffc027','sun':'ff9207 ffe13a','jade':'017e79 14e6bd','ice':'4cdadd abfffd',
 'indigo':'261981 6540dd','white':'d5eaff ffffff','ink':'0e1644 374791','coral':'e51d30 ff8255'}.items()}
roots=[]
def start(name,angle=9,yaw=-16,pitch=11):
 global root
 root=b.data.objects.new(name,None)
 s.collection.objects.link(root)
 root.rotation_euler=tuple(map(m.radians,(pitch,yaw,angle)))
 roots.append(root)
def parent(o,c,z,x=0,y=0,turn=0):
 o.parent=root
 o.location=(x,y,z)
 o.rotation_euler.z=m.radians(turn)
 o.data.materials.append(M[c])
 return o
def solid(pts,c,z=0,h=.22,r=.065,x=0,y=0,turn=0):
 data=b.data.curves.new(c,'CURVE')
 data.dimensions='2D';data.fill_mode='BOTH'
 data.extrude=h/2;data.bevel_depth=r;data.bevel_resolution=6
 spl=data.splines.new('POLY')
 spl.points.add(len(pts)-1)
 for v,(u,w) in zip(spl.points,pts):v.co=(u,w,0,1)
 spl.use_cyclic_u=True
 o=b.data.objects.new(c,data);s.collection.objects.link(o)
 return parent(o,c,z,x,y,turn)
def arc(x,y,r,angle,end,n=16):
 return [(x+r*m.cos(t),y+r*m.sin(t)) for t in (m.radians(angle+(end-angle)*i/n) for i in range(n+1))]
def disk(x,y,size,c,z=0,h=.18,r=.055):
 return solid(arc(0,0,size-r,0,355,71),c,z,h,r,x,y)
def rect(x,y,w,h,corner,c,z=0,depth=.18,bevel=.045,turn=0):
 pts=[]
 for a,dx,dy in [(0,1,1),(90,-1,1),(180,-1,-1),(270,1,-1)]:
  pts+=arc(dx*(w/2-corner),dy*(h/2-corner),corner-bevel,a,a+90,10)
 return solid(pts,c,z,depth,bevel,x,y,turn)
def stroke(x,y,u,v,width=.155,c='white',z=.207):
 return rect((x+u)/2,(y+v)/2,m.hypot(x-u,y-v)+width,width,width*.495,c,z,.036,min(.029,width*.18),m.degrees(m.atan2(v-y,u-x)))
def bead(x,y,r,c='white',z=.23):
 b.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=20)
 o=b.context.object;o.scale=(r,r,r*.66);b.ops.object.shade_smooth()
 return parent(o,c,z,x,y)
def sparkle(x,y,r,c,z):
 pts=[]
 for i in range(64):
  t=2*m.pi*i/64
  pts.append((r*(.85*m.cos(t)**3+.15*m.cos(t)),r*(.85*m.sin(t)**3+.15*m.sin(t))))
 solid(pts,c,z,.06,.03,x,y)
def bubble(color,x,y,z,k,sign):
 pts=arc(.33,.1,.49,0,90)+arc(-.33,.1,.49,90,180)+arc(-.33,-.11,.49,180,270)+[(-.29,-.76),(-.258,-.79),(.01,-.6)]+arc(.33,-.11,.49,270,360)
 solid([(a*k*sign,b*k) for a,b in pts],color,z,.18,.078,x,y)
start('hola',9)
bubble('sky',.23,.29,-.19,.98,-1)
bubble('blue',-.16,-.09,.16,1,1)
for x in [-.51,-.16,.19]:disk(x,-.09,.105,'white',.344,.02,.032)
start('rumbo',-7)
rect(0,0,1.73,1.73,.33,'lilac',0,.23,.10,45)
solid([(-.48,-.46),(-.48,.055)]+arc(-.20,.055,.28,180,90)+[(.11,.335),(.11,.54),(.57,.23),(.57,.17),(.11,-.16),(.11,.065),(-.15,.065),(-.19,.025),(-.19,-.46)],'white',.245,.035,.033)
start('ritmo',9)
def bez(a,b,c,d):
 return [tuple((1-t)**3*j+3*t*(1-t)**2*k+3*t*t*(1-t)*l+t**3*q for j,k,l,q in zip(a,b,c,d)) for t in (i/18 for i in range(18))]
half=(bez((0,.477),(.31,.9),(.965,.73),(.965,.182))
 +bez((.965,.182),(.965,-.19),(.59,-.55),(.102,-.865))
 +bez((.102,-.865),(.069,-.887),(.03,-.9),(0,-.9)))
pts=half+[(0,-.90)]+[(-x,y) for x,y in reversed(half[1:])]
solid(pts,'mango',0,.20,.079)
stroke(.04,-.21,.04,.37,.147)
stroke(.04,.37,.33,.22,.16,z=.21)
disk(-.092,-.21,.213,'white',.211,.03,.04)
start('hora',-8)
rect(0,.93,.5,.28,.13,'pink',-.05,.16,.05)
disk(0,-.06,.985,'pink',0,.27,.085)
disk(0,-.06,.77,'white',.215,.04,.035)
stroke(0,-.06,.0,.42,.17,'pink',.31)
stroke(0,-.06,.35,-.25,.17,'pink',.31)
bead(0,-.06,.13,'pink',.336)
for x,y in [(-.58,-.06),(0,-.64),(.58,-.06)]: bead(x,y,.057,'pink',.275)
start('tiempo',7)
for a in range(0,360,45):
 u=m.cos(m.radians(a));v=m.sin(m.radians(a))
 stroke(.38+u*.59,.35+v*.59,.38+u*.72,.35+v*.72,.135,'sun',-.16)
disk(.38,.35,.475,'sun',-.08,.19,.065)
pts=(bez((.48,-.70),(1.06,-.70),(1.08,.16),(.52,.16))
 +bez((.52,.16),(.30,.76),(-.50,.70),(-.60,.088))
 +bez((-.60,.088),(-1.13,.063),(-1.09,-.70),(-.58,-.70)))
solid(pts,'jade',.16,.21,.08)
stroke(-.49,-.30,.21,-.30,.124,'white',.36)
stroke(-.16,-.52,.33,-.52,.102,'white',.36)
start('codigo',8)
rect(0,0,2.13,1.67,.395,'sky',-.08,.24,.082)
rect(0,-.03,1.89,1.40,.292,'ink',.106,.1,.048)
for q in [-1,1]:
 for w in [-1,1]:stroke(q*.415,w*.24,q*.676,0,.15)
stroke(-.124,-.4,.124,.4,.135,'ice')
start('calculo',-9)
rect(0,0,1.86,1.86,.47,'mango',0,.2,.085)
stroke(-.61,.39,-.17,.39);stroke(-.39,.17,-.39,.61)
stroke(.16,.39,.60,.39)
stroke(-.55,-.54,-.23,-.22);stroke(-.23,-.54,-.55,-.22)
for y in [-.50,-.26]: stroke(.17,y,.59,y,.125)
start('salud',7)
pts=[]
for i in range(4):
 a=i*m.pi/2
 pts+=[(u*m.cos(a)-v*m.sin(a),u*m.sin(a)+v*m.cos(a)) for u,v in ([(.34,.34)]+arc(.20,.827,.14,0,90)+arc(-.20,.827,.14,90,180))]
solid(pts,'pink',0,.23,.066)
for a,b1 in zip([(-.8,0),(-.32,0),(-.12,.32),(.1,-.32),(.32,0)], [(-.32,0),(-.12,.32),(.1,-.32),(.32,0),(.8,0)]):stroke(*a,*b1,.126)
start('ley',-6)
rect(0,-.756,1.86,.302,.125,'jade',.01,.19,.055)
for x in [-.59,0,.59]:rect(x,-.152,.347,.96,.135,'jade',-.05,.18,.055)
solid([(-.97,.31),(-.97,.45),(0,.98),(.97,.45),(.97,.31)],'jade',.072,.18,.07)
disk(0,.61,.119,'white',.24,.022,.026)
start('negocios',6)
for x,h,c in [(-.67,.84,'lilac'),(0,1.29,'indigo'),(.67,1.93,'lilac')]:
 rect(x,h/2-.94,.559,h,.197,c,0,.28,.08)
start('creativo',-10)
for i,c in enumerate(['pink','lilac','sky','jade','mango','coral']):
 a=i*m.pi/3
 rect(.53*m.cos(a),.53*m.sin(a),1.09,.69,.34,c,.03*i,.21,.061,i*60)
disk(0,0,.311,'white',.33,.06,.05)
start('lectura',7)
for q in [-1,1]:
 solid([(x*q,y) for x,y in [(.074,-.78),(.41,-.615),(.99,-.62),(.99,.79),(.46,.79),(.074,.61)]],'pink',0,.17,.065)
 for y in [.32,.055,-.21]:stroke(q*.29,y,q*.76,y+.045,.11)
start('ideas',8)
for i in range(8):
 x=m.cos(i*m.pi/4);y=m.sin(i*m.pi/4)
 rect(x*.51,y*.51,1.03,.464,.23,'jade',0,.196,.062,45*i)
disk(0,0,.354,'white',.212,.033,.04)
start('metodo',9)
for i,(c,y) in enumerate([('indigo',-.45),('lilac',0),('sky',.45)]):
 solid([(-.938,-.023),(-.938,.023),(-.038,.49),(.038,.49),(.938,.023),(.938,-.023),(.038,-.49),(-.038,-.49)],c,i*.27-.27,.14,.064,0,y)
sparkle(0,.45,.32,'white',.441)
start('logro',-9)
solid([(m.cos(k*m.pi/3+.52),m.sin(k*m.pi/3+.52)) for k in range(6)],'mango',0,.27,.087)
sparkle(0,0,.64,'white',.253)
for i,root in enumerate(roots):
 for other in roots:
  for item in other.children:item.hide_render=other!=root
 s.render.filepath=str(OUT/(root.name+'.png'))
 b.ops.render.render(write_still=True)
for i,root in enumerate(roots):
 for item in root.children:item.hide_render=False
 root.location=(3*(i%5-2),3*(1-i//5),0)
cam.data.ortho_scale=16
s.render.resolution_x=1800;s.render.resolution_y=1100
s.render.filepath='//Relieves.png'
s.render.use_file_extension=True
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGBA'
s.render.image_settings.color_depth='8'
s.render.resolution_percentage=100
s.render.film_transparent=True
b.context.preferences.filepaths.save_version=0
b.ops.wm.save_as_mainfile(filepath=str(D/'Relieves.blend'))
