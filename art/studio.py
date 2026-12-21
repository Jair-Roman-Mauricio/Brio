import bpy as b, math as m, os
from mathutils import Vector
from pathlib import Path
D=Path(__file__).resolve().parent
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene;s.render.engine='CYCLES';s.cycles.samples=8;s.cycles.use_denoising=True
s.render.film_transparent=True;s.render.resolution_percentage=100;s.render.image_settings.color_mode='RGBA'
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
s.world=b.data.worlds.new("Skylight");s.world.color=(.52,.58,.75)
def aim(o):o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
b.ops.object.camera_add(location=(0,-12,2));cam=s.camera=b.context.object;aim(cam);cam.data.type='ORTHO'
for p,power,z,col in [((-4,-5,6),650,4,(1,.92,.86)),((5,-3,2),280,4,(.6,.8,1)),((1,3,4),850,3,(.86,1,1))]:
 b.ops.object.light_add(type='AREA',location=p);o=b.context.object;o.data.energy=power;o.data.shape='DISK';o.data.size=z;o.data.color=col;aim(o)
mat={}
for name,h in dict(fur='c37a40',tan='e29b58',brown='713918',nose='351912',latte='ffe0a6',blu='3266fe',navy='101537',aqua='00c5b5',mint='3bedcd',light='abffea',milk='fff9eb',gold='ff9e0e',sun='ffcf26',pink='ff578d',red='ff3850',purple='7145fa',vio='a886ff',white='ffffff',green='27dd85').items():
 a=b.data.materials.new(name);a.use_nodes=True;n=a.node_tree.nodes.get('Principled BSDF');n.inputs['Base Color'].default_value=tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,);n.inputs['Roughness'].default_value=.235;n.inputs['Coat Weight'].default_value=.32;mat[name]=a
def group(name,parent=None,p=(0,0,0)):
 o=b.data.objects.new(name,None);s.collection.objects.link(o);o.parent=parent;o.location=p;return o
def pose(o,p,r,color,parent):
 o.parent=parent or root;o.location=p;o.rotation_euler=r;o.data.materials.append(mat[color]);return o
def ball(p,sz,color,r=(0,0,0),parent=None):
 b.ops.mesh.primitive_uv_sphere_add(segments=40,ring_count=24);o=b.context.object;o.scale=sz;b.ops.object.shade_smooth();return pose(o,p,r,color,parent)
def box(p,sz,color,bev=.1,r=(0,0,0),parent=None):
 b.ops.mesh.primitive_cube_add();o=b.context.object;o.dimensions=sz;b.ops.object.transform_apply(location=False,rotation=False,scale=True);mod=o.modifiers.new('Soft','BEVEL');mod.width=bev;mod.segments=6;o.modifiers.new('Normals','WEIGHTED_NORMAL');return pose(o,p,r,color,parent)
def poly(p,pts,color,depth=.22,bev=.07,parent=None):
 mesh=b.data.meshes.new(color);N=len(pts);mesh.from_pydata([(x,y,z) for y in [-depth/2,depth/2] for x,z in pts],[],[list(range(N)),list(reversed(range(N,2*N)))]+[(j,j+N,(j+1)%N+N,(j+1)%N) for j in range(N)])
 o=b.data.objects.new(color,mesh);s.collection.objects.link(o);mod=o.modifiers.new('Soft','BEVEL');mod.width=bev;mod.segments=5;o.modifiers.new('Normals','WEIGHTED_NORMAL');return pose(o,p,(0,0,0),color,parent)
def star(p,k):
 return poly(p,[(m.sin(-j*m.pi/5)*k*(.55 if j%2 else 1),m.cos(j*m.pi/5)*k*(.55 if j%2 else 1)) for j in range(10)],'sun',k*.5,k*.17)
def render(name,size,scale):
 s.render.resolution_x=s.render.resolution_y=size;cam.data.ortho_scale=scale;s.render.filepath=str(D.parent/'public'/f'{name}.png');b.ops.render.render(write_still=True)
root=group('Bri')
ball((0,0,-.54),(.91,.74,1.01),'fur')
ball((0,-.49,-.69),(.71,.31,.73),'latte')
head=group('Cabeza',root,(0,-.17,.34))
box((0,0,0),(2.23,1.71,1.78),'tan',.785,parent=head)
eyes=[];arms=[]
for i in [-1,1]:
 ball((i*.815,.09,.742),(.216,.167,.245),'brown',(0,i*.41,0),head)
 ball((i*.815,-.04,.742),(.133,.079,.148),'fur',(0,i*.41,0),head)
 eye=group('Ojo',head,(i*.637,-.785,.16));eyes.append(eye)
 ball((0,0,0),(.111,.078,.149),'nose',parent=eye)
 ball((-.026,-.07,.056),(.036,.018,.039),'white',parent=eye)
 ball((i*.779,-.751,-.069),(.118,.043,.061),'pink',(0,0,i*.44),head)
 ball((i*.452,-.34,-1.31),(.329,.48,.258),'brown')
 arm=group('Saludo',root,(i*.728,-.35,-.56));arms.append(arm)
 ball((i*.238,0,0),(.426,.246,.221),'fur',parent=arm)
 ball((i*.508,-.018,0),(.182,.205,.179),'brown',parent=arm)
 for j in range(3):ball((i*.622,-.133,(j-1)*.092),(.074,.065,.044),'nose',parent=arm)
box((0,-.832,-.162),(1.093,.69,.848),'brown',.319,parent=head)
for i in [-1,1]:
 ball((.169*i,-1.178,-.04),(.065,.035,.089),'nose',(0,i*.45,0),head)
 box((i*.091,-1.181,-.322),(.209,.041,.044),'nose',.02,(0,-.29*i,0),head)
box((0,-1.18,-.245),(.045,.039,.133),'nose',.019,parent=head)
fruit=group('Mandarina',head,(0,0,1.124))
ball((0,0,0),(.37,.359,.317),'gold',parent=fruit)
ball((.154,0,.346),(.24,.115,.067),'green',(0,-.33,0),fruit)
box((0,0,.321),(.056,.066,.162),'brown',.025,parent=fruit)
star((-.05,-.817,-.828),.261)
stars=[star((-1.48,0,1.095),.273),star((1.617,0,.752),.224),star((1.39,0,-1.21),.195)]
s.frame_end=60;s.render.fps=24
for f in range(1,62):
 t=(f-1)*m.tau/60
 root.location.z=.13*m.sin(t);root.rotation_euler=(.06*m.cos(t),-.07*m.cos(t),-.12+.22*m.sin(t));root.keyframe_insert('location',frame=f);root.keyframe_insert('rotation_euler',frame=f)
 for eye in eyes:eye.scale.z=1-.95*m.exp(-((f-40)/1.4)**2);eye.keyframe_insert('scale',frame=f)
 head.rotation_euler.y=.106*m.sin(t);head.keyframe_insert('rotation_euler',frame=f);fruit.rotation_euler.y=.18*m.sin(t+.6);fruit.keyframe_insert('rotation_euler',frame=f)
 for j,a in enumerate(arms):a.rotation_euler.y=-(.52+.46*m.sin(2*t)) if j else -.69+.18*m.sin(t);a.keyframe_insert('rotation_euler',frame=f)
 for j,o in enumerate(stars):o.rotation_euler.z=t+j;o.rotation_euler.y=.26*m.sin(t+j);o.keyframe_insert('rotation_euler',frame=f)
s.frame_set(1);render('bri',768,4.38)
s.render.resolution_x=s.render.resolution_y=400;s.render.filepath='//../frames/f'
b.ops.wm.save_as_mainfile(filepath=str(D/'Bri.blend'))
b.ops.render.render(animation=True)
