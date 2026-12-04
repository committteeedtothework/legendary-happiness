"""Rebuild the original DCSMCRAFT Lord Verity mesh using Blender 4.3+.

Reference appearance: Horror Skunx / Lord Verity, documented in LORD-VERITY.md.
This is a new mesh, not the creator's or a Sketchfab author's original asset.
"""
import bpy, math, json, bisect
from mathutils import Vector, Matrix, Euler
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.scene.render.fps=28
bpy.context.scene.frame_start=0
parts=[]

def material(name, color, roughness=.5, metallic=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=roughness;p.inputs['Metallic'].default_value=metallic
    return m

ivory=material('Ivory wool',(.89,.86,.78),.65)
white=material('White shirt',(.98,.98,.93),.62)
gold=material('Gold satin',(.91,.58,.075),.3,.2)
skin=material('Ochre skin',(.48,.285,.105),.78)
lip=material('Sculpted creases',(.29,.155,.053),.84)
black=material('Recessed eyes',(.021,.017,.01),.5)
shoe=material('Polished shoes',(.035,.021,.011),.27)
teeth=material('Ivory teeth',(.95,.89,.69),.38)
mouth=material('Mouth interior',(.007,.003,.001),.95)
bone_defs={
 'Root':((0,0,0),(0,0,.2),None),
 'Hips':((0,0,1.05),(0,0,1.25),'Root'),
 'Spine':((0,0,1.25),(0,0,1.59),'Hips'),
 'Chest':((0,0,1.59),(0,0,1.88),'Spine'),
 'Neck':((0,0,1.88),(0,0,2.01),'Chest'),
 'Head':((0,0,2.01),(0,0,2.38),'Neck'),
}
for side,s in [('L',-1),('R',1)]:
    bone_defs.update({
     f'UpperArm.{side}':((s*.25,0,1.81),(s*.56,0,1.65),'Chest'),
     f'Forearm.{side}':((s*.56,0,1.65),(s*.81,-.035,1.52),f'UpperArm.{side}'),
     f'Hand.{side}':((s*.81,-.035,1.52),(s*.96,-.045,1.45),f'Forearm.{side}'),
     f'Thigh.{side}':((s*.12,0,1.10),(s*.12,0,.60),'Hips'),
     f'Shin.{side}':((s*.12,0,.60),(s*.12,0,.12),f'Thigh.{side}'),
     f'Foot.{side}':((s*.12,0,.12),(s*.12,-.18,.065),f'Shin.{side}'),
    })
bone_defs['Jaw']=((0,.01,2.125),(0,-.09,2.04),'Head')
bone_defs['Cane']=((-.855,-.04,1.48),(-.855,-.04,.95),'Hand.L')
arm_data=bpy.data.armatures.new('Lord Verity skeleton');rig=bpy.data.objects.new('LordVerity',arm_data)
bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(head,tail,parent) in bone_defs.items():
    b=arm_data.edit_bones.new(name);b.head=head;b.tail=tail
    if parent:b.parent=arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT');rig.select_set(False)

def bind(obj,bone,mat):
    obj.data.materials.append(mat)
    for f in obj.data.polygons:f.use_smooth=True
    g=obj.vertex_groups.new(name=bone);g.add(list(range(len(obj.data.vertices))),1,'REPLACE')
    parts.append(obj);return obj

def ellipsoid(name,loc,scale,mat,bone,segments=20,rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,location=loc)
    o=bpy.context.object;o.name=name;o.scale=scale;return bind(o,bone,mat)

def tube(name,a,b,r1,r2,mat,bone,ellipse=1):
    a,b=Vector(a),Vector(b);axis=(b-a).normalized();u=axis.cross(Vector((0,1,0))).normalized()
    if not u.length:u=Vector((1,0,0))
    v=axis.cross(u).normalized();verts=[];faces=[];N=16;R=5
    for j in range(R):
        t=j/(R-1);r=r1+(r2-r1)*t
        for i in range(N):
            p=a.lerp(b,t)+u*(math.cos(i*math.tau/N)*r)+v*(math.sin(i*math.tau/N)*r*ellipse)
            verts.append(p)
    for j in range(R-1):
        for i in range(N):
            n=(i+1)%N;faces.append((j*N+i,j*N+n,(j+1)*N+n,(j+1)*N+i))
    faces.extend([tuple(reversed(range(N))),tuple((R-1)*N+i for i in range(N))])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);return bind(o,bone,mat)

def patch(name,verts,faces,mat,bone):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
    solid=o.modifiers.new('Tailored thickness','SOLIDIFY');solid.thickness=.008
    bevel=o.modifiers.new('Soft seams','BEVEL');bevel.width=.012;bevel.segments=2
    bpy.context.view_layer.objects.active=o
    for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
    return bind(o,bone,mat)

def surface(name,verts,faces,mat,bone):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
    return bind(o,bone,mat)

def loft(name,sections,mat,bone,segments=40):
    # Rounded cross-sections produce a continuous tailored/sculpted silhouette.
    verts=[];faces=[]
    for z,rx,ry,cy in sections:
        for i in range(segments):
            a=i*math.tau/segments
            verts.append((rx*math.cos(a),cy+ry*math.sin(a),z))
    for j in range(len(sections)-1):
        for i in range(segments):
            n=(i+1)%segments;faces.append((j*segments+i,j*segments+n,(j+1)*segments+n,(j+1)*segments+i))
    faces.extend([tuple(reversed(range(segments))),tuple((len(sections)-1)*segments+i for i in range(segments))])
    o=surface(name,verts,faces,mat,bone)
    sub=o.modifiers.new('Sculpted contours','SUBSURF');sub.levels=2
    bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=sub.name)
    return o

def strand(name,points,radius,mat,bone='Head'):
    curve=bpy.data.curves.new(name,'CURVE');curve.dimensions='3D';curve.resolution_u=6
    curve.bevel_depth=radius;curve.bevel_resolution=2
    spline=curve.splines.new('BEZIER');spline.bezier_points.add(len(points)-1)
    for i,(p,co) in enumerate(zip(spline.bezier_points,points)):
        p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO';p.radius=max(.15,1-i/(len(points)-.6))
    o=bpy.data.objects.new(name,curve);bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o.select_set(False)
    return bind(o,bone,mat)

def tooth(name,loc,scale,angle,bone='Head'):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bevel=o.modifiers.new('Rounded enamel','BEVEL');bevel.width=.003;bevel.segments=3
    bpy.ops.object.modifier_apply(modifier=bevel.name);o.rotation_euler.y=angle
    return bind(o,bone,teeth)

def recess(obj,name,loc,scale,tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=20,location=loc)
    cutter=bpy.context.object;cutter.name=name;cutter.scale=scale;cutter.rotation_euler.y=tilt
    bpy.context.view_layer.objects.active=obj
    boolean=obj.modifiers.new(name,'BOOLEAN');boolean.operation='DIFFERENCE';boolean.object=cutter
    bpy.ops.object.modifier_apply(modifier=boolean.name);bpy.data.objects.remove(cutter,do_unlink=True)
    obj.vertex_groups['Head'].add(list(range(len(obj.data.vertices))),1,'REPLACE')
    for f in obj.data.polygons:f.use_smooth=True

# A tailored, tapered silhouette with actual lapels, seams and coat tails.
loft('Fitted jacket',[(1.19,.18,.106,.025),(1.31,.19,.12,.02),(1.48,.205,.135,.02),(1.67,.255,.14,.018),(1.80,.27,.12,.015),(1.87,.15,.09,.01)],ivory,'Chest')
ellipsoid('Waistcoat',(0,-.123,1.46),(.176,.035,.31),gold,'Spine')
patch('Shirt front',[(-.095,-.148,1.83),(.095,-.148,1.83),(.055,-.17,1.49),(-.055,-.17,1.49)],[(0,1,2,3)],white,'Chest')
for side,s in [('L',-1),('R',1)]:
    patch('Notched lapel '+side,[(s*.075,-.145,1.85),(s*.22,-.115,1.77),(s*.17,-.153,1.70),(s*.205,-.14,1.67),(s*.055,-.18,1.41),(s*.09,-.181,1.62)],[(0,1,2,3,4,5)],white,'Chest')
    patch('Collar '+side,[(0,-.17,1.81),(s*.108,-.14,1.86),(s*.13,-.185,1.76),(s*.055,-.195,1.72)],[(0,1,2,3)],white,'Neck')
    patch('Long front coat '+side,[(s*.075,-.125,1.43),(s*.205,-.09,1.48),(s*.28,-.065,.77),(s*.10,-.10,.70)],[(0,1,2,3)],ivory,'Hips')
    patch('Long back coat '+side,[(s*.01,.13,1.43),(s*.20,.09,1.44),(s*.27,.13,.74),(s*.025,.17,.70)],[(0,1,2,3)],ivory,'Hips')
    patch('Side coat '+side,[(s*.20,-.09,1.44),(s*.20,.09,1.44),(s*.27,.13,.74),(s*.28,-.065,.77)],[(0,1,2,3)],ivory,'Hips')
    ellipsoid('Tailored shoulder '+side,(s*.25,0,1.79),(.103,.109,.112),ivory,'UpperArm.'+side)
    tube('Sleeve '+side,(s*.27,0,1.80),(s*.56,0,1.65),.11,.078,ivory,'UpperArm.'+side)
    tube('Forearm sleeve '+side,(s*.56,0,1.65),(s*.81,-.035,1.52),.078,.055,ivory,'Forearm.'+side)
    for j in range(2):
        a=Vector((s*.29,0,1.79)).lerp(Vector((s*.56,0,1.65)),.34+j*.28)
        b=a+Vector((s*.025,0,-.012));tube('Gold sleeve braid '+side+str(j),a,b,.112-j*.004,.112-j*.004,gold,'UpperArm.'+side)
    ellipsoid('Elbow '+side,(s*.56,0,1.65),(.077,.077,.078),ivory,'Forearm.'+side,16,8)
    a=Vector((s*.56,0,1.65));b=Vector((s*.81,-.035,1.52));axis=(b-a).normalized()
    tube('Shirt cuff '+side,b-axis*.035,b+axis*.014,.059,.057,white,'Forearm.'+side)
    ellipsoid('Gold cufflink '+side,(s*.79,-.095,1.53),(.012,.009,.012),gold,'Forearm.'+side,12,8)
    ellipsoid('Hand '+side,(s*.855,-.04,1.495),(.075,.029,.043),skin,'Hand.'+side)
    for j in range(4):
        base=(s*.88,-.07+j*.019,1.49);tip=(s*(.99-(abs(j-1.5)*.015)),-.07+j*.023,1.445-j*.003)
        tube('Finger '+side+str(j),base,tip,.009,.006,skin,'Hand.'+side)
    tube('Thumb '+side,(s*.84,-.065,1.47),(s*.89,-.104,1.425),.013,.008,skin,'Hand.'+side)
    tube('Trouser thigh '+side,(s*.12,0,1.10),(s*.12,0,.60),.105,.073,ivory,'Thigh.'+side,1.04)
    ellipsoid('Trouser knee '+side,(s*.12,0,.60),(.074,.08,.08),ivory,'Shin.'+side,16,8)
    tube('Trouser shin '+side,(s*.12,0,.60),(s*.12,0,.12),.074,.059,ivory,'Shin.'+side,1.08)
    tube('Gold trouser seam '+side,(s*.205,0,1.05),(s*.181,0,.61),.007,.006,gold,'Thigh.'+side)
    ellipsoid('White dress shoe '+side,(s*.12,-.075,.075),(.081,.185,.065),white,'Foot.'+side)
    tube('Gold shoe welt '+side,(s*.12,-.075,.025),(s*.12,-.075,.034),.08,.08,gold,'Foot.'+side,1.95)
    ellipsoid('Spat '+side,(s*.12,-.015,.14),(.068,.089,.075),white,'Foot.'+side)
    for j in range(3):ellipsoid('Spat button '+side+str(j),(s*.185,-.026,.09+j*.035),(.009,.011,.008),gold,'Foot.'+side,8,6)
ellipsoid('Tie knot',(0,-.20,1.73),(.04,.022,.045),gold,'Chest',12,8)
patch('Gold tie',[(-.018,-.204,1.72),(.018,-.204,1.72),(.04,-.205,1.48),(0,-.21,1.425),(-.04,-.205,1.48)],[(0,1,2,3,4)],gold,'Chest')
for j in range(4):ellipsoid('Waistcoat button '+str(j),(0,-.162,1.49-j*.065),(.009,.01,.009),white,'Spine',8,6)
patch('Breast pocket',[(-.205,-.127,1.68),(-.112,-.155,1.68),(-.112,-.154,1.665),(-.205,-.128,1.665)],[(0,1,2,3)],gold,'Chest')
patch('Pocket square',[(-.198,-.133,1.683),(-.185,-.139,1.72),(-.165,-.147,1.695),(-.141,-.153,1.725),(-.12,-.159,1.684)],[(0,1,2,3,4)],white,'Chest')
strand('Waistcoat watch chain',[(.04,-.172,1.45),(.07,-.178,1.38),(.135,-.162,1.36),(.17,-.143,1.43)],.0035,gold,'Spine')
tube('Neck',(0,0,1.85),(0,0,2.04),.068,.075,skin,'Neck')

# Bald, elongated ochre head, with sockets physically carved into the skull.
head=loft('Bald sculpted head',[(1.975,.064,.066,-.029),(2.005,.098,.09,-.032),(2.055,.13,.11,-.017),(2.13,.155,.125,0),(2.23,.163,.133,.007),(2.34,.16,.122,.01),(2.405,.136,.103,.012),(2.425,.07,.065,.012)],skin,'Head')
for s in [-1,1]:recess(head,'Recessed eye socket',(s*.077,-.119,2.267),(.064,.063,.073),-s*.16)
recess(head,'Recessed mouth',(0,-.13,2.105),(.158,.091,.066))
jaw=head.vertex_groups.new(name='Jaw')
for v in head.data.vertices:
    amount=max(0,min(1,(2.135-v.co.z)/.09))
    if amount:
        jaw.add([v.index],amount,'REPLACE');head.vertex_groups['Head'].add([v.index],1-amount,'REPLACE')
ellipsoid('Deep mouth interior',(0,-.071,2.10),(.143,.068,.052),mouth,'Head',28,16)
for s in [-1,1]:
    ellipsoid('Cheekbone',(s*.124,-.08,2.17),(.034,.029,.056),skin,'Head',24,14)
    eye=ellipsoid('Inset dark eye',(s*.077,-.094,2.268),(.046,.015,.055),black,'Head',28,16);eye.rotation_euler.y=-s*.16
    strand('Sculpted brow',[(s*.024,-.128,2.322),(s*.071,-.133,2.344),(s*.127,-.085,2.332)],.009,skin)
    strand('Lower socket fold',[(s*.035,-.125,2.208),(s*.08,-.121,2.195),(s*.124,-.091,2.218)],.003,lip)
    strand('Smile crease',[(s*.058,-.132,2.18),(s*.10,-.12,2.157),(s*.14,-.085,2.176)],.003,lip)
    strand('Temple crease',[(s*.128,-.084,2.32),(s*.146,-.065,2.275),(s*.14,-.069,2.23)],.0025,lip)
ellipsoid('Long nose bridge',(0,-.119,2.227),(.027,.035,.063),skin,'Head',24,16)
ellipsoid('Broad nose tip',(0,-.155,2.18),(.036,.034,.026),skin,'Head',24,16)
for s in [-1,1]:ellipsoid('Nostril',(s*.02,-.181,2.171),(.01,.004,.006),lip,'Head',12,8)
verts=[];faces=[]
for i in range(33):
    t=(i-16)/16;x=t*.151;y=-.153+.046*t*t
    verts.extend([(x,y,2.119+.036*abs(t)**1.5),(x,y-.001,2.042+.113*abs(t)**2)])
    if i:faces.append((2*i-2,2*i,2*i+1,2*i-1))
surface('Curved grin cavity',verts,faces,mouth,'Head')
for i in range(10):
    t=(i-4.5)/4.5;x=t*.127;y=-.156+.043*t*t;h=.036-.012*abs(t)+.004*math.sin(i*2.3)
    tooth('Crooked upper tooth '+str(i),(x,y,2.119+.032*abs(t)**1.5-h/2),(.022-.004*abs(t),.016,h),-t*.24+.11*math.sin(i*2.4))
for i in range(9):
    t=(i-4)/4;x=t*.12;y=-.157+.042*t*t;h=.023+.003*math.sin(i*1.7)
    tooth('Crooked lower tooth '+str(i),(x,y,2.049+.087*abs(t)**2+h*.31),(.021-.003*abs(t),.014,h),t*.3+.13*math.sin(i*2.1),'Jaw')
strand('Lower smile edge',[(-.15,-.11,2.156),(-.10,-.14,2.071),(0,-.156,2.038),(.10,-.14,2.071),(.15,-.11,2.156)],.005,lip,'Jaw')

# Broad fedora with pinched crown, curled brim and continuous gold band.
verts=[];faces=[];N=64
for j,r in enumerate([.51,.68,.86,1]):
    for i in range(N):
        a=i*math.tau/N
        verts.append((.37*r*math.cos(a),.01+.285*r*math.sin(a),2.392+.027*r*r*math.cos(a)**2-.025*r*r*max(0,-math.sin(a))))
        if j:faces.append(((j-1)*N+i,(j-1)*N+(i+1)%N,j*N+(i+1)%N,j*N+i))
brim=surface('Curled fedora brim',verts,faces,ivory,'Head');solid=brim.modifiers.new('Felt thickness','SOLIDIFY');solid.thickness=.012
bpy.context.view_layer.objects.active=brim;bpy.ops.object.modifier_apply(modifier=solid.name)
loft('Pinched fedora crown',[(2.391,.178,.143,.012),(2.435,.176,.14,.012),(2.51,.16,.132,.015),(2.56,.145,.12,.018),(2.57,.10,.085,.018),(2.545,.055,.07,.018)],ivory,'Head')
loft('Continuous gold hatband',[(2.405,.179,.144,.012),(2.415,.18,.145,.012),(2.442,.177,.142,.012),(2.447,.175,.14,.012)],gold,'Head')
ellipsoid('Hat ribbon knot',(-.175,-.013,2.427),(.013,.041,.02),gold,'Head',16,10)

# The cane appears in the creator's opening, shuffle, lean and solo passages.
tube('Cane shaft',(-.855,-.04,1.47),(-.855,-.04,.055),.012,.01,shoe,'Cane')
ellipsoid('Cane gold handle',(-.855,-.04,1.49),(.032,.032,.032),gold,'Cane',20,12)
tube('Cane ferrule',(-.855,-.04,.055),(-.855,-.04,.08),.012,.012,gold,'Cane')

# Join geometry into one draw mesh while retaining materials and bone groups.
bpy.ops.object.select_all(action='DESELECT')
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();mesh=bpy.context.object;mesh.name='LordVerity_SkinnedMesh'
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
# Subtle original vertex pigmentation gives the ochre skin an organic surface.
# Vertex colors remain self-contained and require no external texture fetch.
colors=mesh.data.color_attributes.new(name='SkinTone',type='BYTE_COLOR',domain='CORNER')
for polygon in mesh.data.polygons:
    is_skin=mesh.data.materials[polygon.material_index]==skin
    for loop in polygon.loop_indices:
        v=mesh.data.vertices[mesh.data.loops[loop].vertex_index].co
        shade=.965+.035*math.sin(v.x*251+v.y*93+v.z*181)*math.sin(v.x*117-v.y*203+v.z*97)
        colors.data[loop].color=(*[c*shade for c in skin.diffuse_color[:3]],1) if is_skin else (1,1,1,1)
node=skin.node_tree.nodes.new('ShaderNodeVertexColor');node.layer_name='SkinTone'
skin.node_tree.links.new(node.outputs['Color'],skin.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
mod=mesh.modifiers.new('Skin','ARMATURE');mod.object=rig;mesh.parent=rig
rig['asset_origin']='Original DCSMCRAFT reference recreation; not the original Horror Skunx or Sketchfab mesh.'
rig['reference']='https://www.youtube.com/watch?v=lhCPiauHI-g'

# In-place actions keep collision and player-owned movement separate from posing.
def make_action(name,seconds,pose):
    action=bpy.data.actions.new(name);rig.animation_data_create();rig.animation_data.action=action
    for frame in range(0,round(seconds*28)+1):
        bpy.context.scene.frame_set(frame)
        t=frame/28
        for b in rig.pose.bones:b.rotation_mode='XYZ';b.rotation_euler=(0,0,0);b.location=(0,0,0);b.scale=(1,1,1)
        bpy.context.view_layer.update()
        pose(t)
        for b in rig.pose.bones:
            b.keyframe_insert(data_path='rotation_euler',frame=frame)
            b.keyframe_insert(data_path='location',frame=frame)
            b.keyframe_insert(data_path='scale',frame=frame)
    track=rig.animation_data.nla_tracks.new();track.name=name;track.strips.new(name,0,action);track.mute=True
    rig.animation_data.action=None

choreography=json.loads((ROOT/'src/verity-choreography-data.json').read_text())
times=[frame['time'] for frame in choreography['frames']]
canonical=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
canonical_inverse=canonical.inverted()

def rotation(angles):
    return canonical@Euler(angles,'XYZ').to_matrix().to_4x4()@canonical_inverse

def around(point,rot):
    return Matrix.Translation(Vector(point))@rot@Matrix.Translation(-Vector(point))

def interpolate(a,b,u):
    if isinstance(a,dict):return {k:interpolate(a[k],b[k],u) for k in a}
    if isinstance(a,list):return [interpolate(v,w,u) for v,w in zip(a,b)]
    return a+(b-a)*u

def timeline_pose(t):
    i=max(0,min(len(times)-2,bisect.bisect_right(times,t)-1))
    a,b=choreography['frames'][i:i+2]
    return interpolate(a['lord'],b['lord'],max(0,min(1,(t-a['time'])/max(.00001,b['time']-a['time']))))

def orient_bone(name,direction):
    rest=(Vector(bone_defs[name][1])-Vector(bone_defs[name][0])).normalized()
    turn=rest.rotation_difference(direction.normalized())
    return (turn@arm_data.bones[name].matrix_local.to_quaternion()).to_matrix().to_4x4()

def limb_to(upper_name,lower_name,anchor,target,pole):
    upper=rig.pose.bones[upper_name];lower=rig.pose.bones[lower_name]
    first=(Vector(bone_defs[upper_name][1])-Vector(bone_defs[upper_name][0])).length
    second=(Vector(bone_defs[lower_name][1])-Vector(bone_defs[lower_name][0])).length
    delta=target-anchor;axis=delta.normalized();distance=max(abs(first-second)+.002,min(first+second-.002,delta.length))
    along=(first*first-second*second+distance*distance)/(2*distance)
    outward=Vector(pole);outward=(outward-axis*axis.dot(outward)).normalized()
    elbow=anchor+axis*along+outward*math.sqrt(max(0,first*first-along*along))
    upper.matrix=Matrix.Translation(anchor)@orient_bone(upper_name,elbow-anchor)
    bpy.context.view_layer.update()
    lower.matrix=Matrix.Translation(elbow)@orient_bone(lower_name,target-elbow)
    bpy.context.view_layer.update()

def apply_pose(p):
    move=p['root'];leg=.98
    base=around((0,0,.06),rotation([p['lean'],0,0]))@Matrix.Translation(Vector((move[0]*leg,-move[2]*leg,move[1]*leg)))
    hips=base@around((0,0,1.1),rotation(p['hips']))
    torso=hips@around((0,0,1.1),rotation(p['torso']))
    head_pose=torso@around((0,0,2.01),rotation(p['head']))
    for name,matrix in [('Hips',hips),('Spine',torso),('Chest',torso),('Neck',torso),('Head',head_pose)]:
        rig.pose.bones[name].matrix=matrix@arm_data.bones[name].matrix_local
        bpy.context.view_layer.update()
    rig.pose.bones['Jaw'].matrix=head_pose@around((0,.01,2.125),rotation([p['jaw'],0,0]))@arm_data.bones['Jaw'].matrix_local
    bpy.context.view_layer.update()
    for i,(side,s) in enumerate([('L',-1),('R',1)]):
        hand=p['hands'][i];reach=.632
        shoulder=torso@Vector((s*.25,0,1.81))
        target=torso@Vector((hand[0]*.25,-hand[2]*reach,1.1+hand[1]*.71))
        limb_to('UpperArm.'+side,'Forearm.'+side,shoulder,target,(s,0,-.2))
        direction=torso.to_3x3()@Vector((p['palms'][i][0],-p['palms'][i][2],p['palms'][i][1]))
        rig.pose.bones['Hand.'+side].matrix=Matrix.Translation(target)@orient_bone('Hand.'+side,direction)
        bpy.context.view_layer.update()
        if side=='L':
            visible=max(.00001,min(1,p['cane']))
            length=max(.05,target.z-.065)/1.425
            rig.pose.bones['Cane'].matrix=Matrix.Translation(target)@orient_bone('Cane',Vector((0,0,-1)))@Matrix.Diagonal((visible,length*visible,visible,1))
            bpy.context.view_layer.update()
        foot=p['feet'][i];ankle=Vector((foot[0]*.12,-foot[2]*leg,.12+max(0,foot[1])*leg))
        anchor=hips@Vector((s*.12,0,1.1))
        limb_to('Thigh.'+side,'Shin.'+side,anchor,ankle,(s*.15,-1,0))
        pitch=p['footPitch'][i]
        direction=Vector((0,-.18*math.cos(pitch),-.055-.18*math.sin(pitch)))
        rig.pose.bones['Foot.'+side].matrix=Matrix.Translation(ankle)@orient_bone('Foot.'+side,direction)

def remastered_idle(t):
    p=timeline_pose(0);p['hands']=[[-1.3,.4,.1],[1.05,.32,.16]]
    p['palms']=[[0,-1,.12],[0,-1,.12]];p['head']=[.012*math.sin(t*math.pi),0,0]
    p['torso']=[.01*math.sin(t*math.pi),0,0];p['cane']=1;p['jaw']=.018
    apply_pose(p)

def remastered_bow(t):
    p=timeline_pose(0);a=math.sin(min(1,t/3)*math.pi)
    p['hands']=[[-1.3,.4,.1],[1.05,.32,.16]];p['palms']=[[0,-1,.12],[0,-1,.12]]
    p['head']=[.16*a,0,0];p['torso']=[.50*a,0,0];p['cane']=1;p['jaw']=.018
    apply_pose(p)

mesh.hide_set(True)
make_action('Idle',2,remastered_idle)
make_action('VerityDance',choreography['duration'],lambda t:apply_pose(timeline_pose(t)))
make_action('Bow',3,remastered_bow)
mesh.hide_set(False)
for track in rig.animation_data.nla_tracks:track.mute=False
bpy.context.scene.frame_set(0)
for b in rig.pose.bones:b.rotation_euler=(0,0,0);b.location=(0,0,0);b.scale=(1,1,1)
out=ROOT/'public/models/verity';out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='DESELECT');mesh.select_set(True);rig.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out/'lord-verity.glb'),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_apply=False,export_extras=True)
triangles=sum(len(p.vertices)-2 for p in mesh.data.polygons)
(out/'model-info.json').write_text(json.dumps({'origin':'original reference recreation','triangles':triangles,'bones':len(bone_defs),'clips':['Idle','VerityDance','Bow'],'height':2.58,'choreography':choreography['version'],'bpm':choreography['bpm'],'danceDuration':choreography['duration'],'reference':'User-supplied creator image and Horror Skunx music video/tutorial','sources':choreography['sources']},indent=2)+'\n')
print('VERITY_MODEL',triangles,'triangles',len(bone_defs),'bones')
