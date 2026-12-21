from pathlib import Path
exec((Path(__file__).parent/'studio.py').read_text().split("root=group('Bri')")[0])
root=group('Medalla')
for r,minor,y,col in [(.82,.169,0,'aqua'),(.84,.1,-.062,'mint'),(.68,.038,-.054,'light')]:
 b.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=minor,major_segments=64,minor_segments=18)
 b.ops.object.shade_smooth()
 pose(b.context.object,(0,y,0),(m.pi/2,0,0),col,root)
ball((0,.09,0),(.75,.13,.75),'milk')
a=star((0,-.176,0),.614)
for f in range(1,50):
 t=(f-1)*m.tau/48
 root.rotation_euler=(.12+.15*m.sin(t),.077*m.cos(t),.46*m.cos(t));root.keyframe_insert('rotation_euler',frame=f)
 a.rotation_euler.y=t/5;a.keyframe_insert('rotation_euler',frame=f)
s.frame_set(1);render('medal',200,2.24)
s.frame_end=48;s.render.fps=24;s.render.filepath='//../coinframes/c'
b.ops.wm.save_as_mainfile(filepath=str(D/'Medalla.blend'))
b.ops.render.render(animation=True)
