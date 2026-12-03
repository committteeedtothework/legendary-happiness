"""Rebuild the original DCSMCRAFT Lord Verity mesh using Blender 4.3+.

Reference appearance: Horror Skunx / Lord Verity, documented in LORD-VERITY.md.
This is a new mesh, not the creator's or a Sketchfab author's original asset.
"""
import bpy, math, json
from mathutils import Vector, Matrix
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
skin=material('Warm brown skin',(.32,.175,.082),.68)
lip=material('Smile edges',(.19,.076,.033),.7)
hair=material('Swept umber hair',(.038,.019,.009),.78)
hairlight=material('Hair ridges',(.065,.032,.014),.78)
black=material('Eye sockets',(.006,.004,.002),.88)
shoe=material('Polished shoes',(.035,.021,.011),.27)
teeth=material('Ivory teeth',(.95,.89,.69),.38)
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

def tooth(name,loc,scale,angle):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bevel=o.modifiers.new('Rounded enamel','BEVEL');bevel.width=.003;bevel.segments=3
    bpy.ops.object.modifier_apply(modifier=bevel.name);o.rotation_euler.y=angle
    return bind(o,'Head',teeth)

# A tailored, tapered silhouette with actual lapels, seams and coat tails.
loft('Fitted jacket',[(1.19,.18,.106,.025),(1.31,.19,.12,.02),(1.48,.205,.135,.02),(1.67,.255,.14,.018),(1.80,.27,.12,.015),(1.87,.15,.09,.01)],ivory,'Chest')
ellipsoid('Waistcoat',(0,-.123,1.46),(.176,.035,.31),gold,'Spine')
patch('Shirt front',[(-.095,-.148,1.83),(.095,-.148,1.83),(.055,-.17,1.49),(-.055,-.17,1.49)],[(0,1,2,3)],white,'Chest')
for side,s in [('L',-1),('R',1)]:
    patch('Jacket lapel '+side,[(s*.095,-.15,1.83),(s*.25,-.11,1.73),(s*.14,-.18,1.51),(s*.035,-.18,1.60)],[(0,1,2,3)],white,'Chest')
    patch('Collar '+side,[(0,-.17,1.81),(s*.108,-.14,1.86),(s*.13,-.185,1.76),(s*.055,-.195,1.72)],[(0,1,2,3)],white,'Neck')
    patch('Coat tail '+side,[(s*.025,-.105,1.39),(s*.23,-.09,1.45),(s*.255,.035,.91),(s*.07,-.005,.87)],[(0,1,2,3)],ivory,'Hips')
    ellipsoid('Shoulder '+side,(s*.25,0,1.79),(.12,.12,.13),ivory,'UpperArm.'+side)
    tube('Sleeve '+side,(s*.27,0,1.80),(s*.56,0,1.65),.11,.078,ivory,'UpperArm.'+side)
    tube('Forearm sleeve '+side,(s*.56,0,1.65),(s*.81,-.035,1.52),.078,.055,ivory,'Forearm.'+side)
    for j in range(3):
        a=Vector((s*.29,0,1.79)).lerp(Vector((s*.56,0,1.65)),.18+j*.2)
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
    ellipsoid('Shoe '+side,(s*.12,-.075,.075),(.081,.18,.073),shoe,'Foot.'+side)
    ellipsoid('Spat '+side,(s*.12,-.015,.14),(.068,.089,.075),white,'Foot.'+side)
    for j in range(3):ellipsoid('Spat button '+side+str(j),(s*.185,-.026,.09+j*.035),(.009,.011,.008),gold,'Foot.'+side,8,6)
ellipsoid('Tie knot',(0,-.20,1.73),(.04,.022,.045),gold,'Chest',12,8)
patch('Gold tie',[(-.018,-.204,1.72),(.018,-.204,1.72),(.04,-.205,1.48),(0,-.21,1.425),(-.04,-.205,1.48)],[(0,1,2,3,4)],gold,'Chest')
for j in range(4):ellipsoid('Waistcoat button '+str(j),(0,-.162,1.49-j*.065),(.009,.01,.009),white,'Spine',8,6)
patch('Breast pocket',[(-.205,-.127,1.68),(-.112,-.155,1.68),(-.112,-.154,1.665),(-.205,-.128,1.665)],[(0,1,2,3)],gold,'Chest')
patch('Pocket square',[(-.198,-.133,1.683),(-.185,-.139,1.72),(-.165,-.147,1.695),(-.141,-.153,1.725),(-.12,-.159,1.684)],[(0,1,2,3,4)],white,'Chest')
strand('Waistcoat watch chain',[(.04,-.172,1.45),(.07,-.178,1.38),(.135,-.162,1.36),(.17,-.143,1.43)],.0035,gold,'Spine')
tube('Neck',(0,0,1.85),(0,0,2.04),.068,.075,skin,'Neck')

# A longer gaunt face, hollow sockets and a curved two-row grin.
loft('Sculpted head',[(1.97,.07,.065,-.018),(2.005,.112,.098,-.02),(2.05,.145,.115,-.008),(2.12,.173,.13,0),(2.23,.18,.132,.005),(2.33,.169,.12,.01),(2.39,.13,.10,.01),(2.405,.06,.06,.01)],skin,'Head')
for s in [-1,1]:
    ellipsoid('Cheekbone',(s*.133,-.085,2.16),(.046,.041,.061),skin,'Head',24,14)
    ellipsoid('Socket rim',(s*.082,-.112,2.245),(.069,.027,.067),lip,'Head',28,16)
    eye=ellipsoid('Hollow eye',(s*.082,-.133,2.247),(.056,.014,.053),black,'Head',28,16);eye.rotation_euler.y=-s*.13
    strand('Sculpted brow',[(s*.024,-.14,2.303),(s*.077,-.142,2.316),(s*.139,-.103,2.302)],.013,skin)
    strand('Lower socket fold',[(s*.032,-.136,2.20),(s*.085,-.134,2.187),(s*.132,-.109,2.206)],.004,lip)
    ellipsoid('Ear',(s*.179,.005,2.205),(.026,.025,.052),skin,'Head',20,12)
    ellipsoid('Ear fold',(s*.192,-.016,2.205),(.012,.008,.031),lip,'Head',16,10)
    strand('Smile crease',[(s*.058,-.147,2.167),(s*.10,-.136,2.15),(s*.15,-.107,2.17)],.004,lip)
ellipsoid('Nose bridge',(0,-.129,2.222),(.025,.027,.064),skin,'Head',24,16)
ellipsoid('Nose tip',(0,-.169,2.174),(.032,.03,.026),skin,'Head',24,16)
for s in [-1,1]:ellipsoid('Nostril',(s*.019,-.184,2.161),(.009,.004,.005),lip,'Head',12,8)
verts=[];faces=[]
for i in range(33):
    t=(i-16)/16;x=t*.151;y=-.153+.046*t*t
    verts.extend([(x,y,2.119+.036*abs(t)**1.5),(x,y-.001,2.042+.113*abs(t)**2)])
    if i:faces.append((2*i-2,2*i,2*i+1,2*i-1))
surface('Curved grin cavity',verts,faces,black,'Head')
for i in range(13):
    t=(i-6)/6;x=t*.135;y=-.162+.043*t*t;h=.032-.017*abs(t)**1.5
    tooth('Upper tooth '+str(i),(x,y,2.119+.036*abs(t)**1.5-h/2),(.0185-.005*abs(t),.014,h),-t*.28)
    tooth('Lower tooth '+str(i),(x,y+.001,2.047+.098*abs(t)**2+h*.31),(.018-.005*abs(t),.012,h*.62),t*.33)
strand('Lower smile edge',[(-.15,-.11,2.156),(-.10,-.14,2.071),(0,-.156,2.038),(.10,-.14,2.071),(.15,-.11,2.156)],.005,lip)

# Swept-back locks frame the face and give the hat a believable hairline.
for s in [-1,1]:
    for j in range(7):
        y=-.075+j*.029
        strand('Side swept hair',[(s*.14,y,2.395),(s*(.18+.004*j),y+.014,2.32),(s*(.18+.002*j),y+.025,2.22),(s*.165,y+.043,2.09+.012*j)],.022,hair if j%2 else hairlight)
    for j in range(4):
        x=s*(.035+j*.032)
        strand('Swept fringe',[(x,.0,2.402),(x,-.09,2.38),(x+s*.027,-.126,2.331+j*.005)],.014,hair)

# Broad fedora with pinched crown, curled brim and continuous gold band.
verts=[];faces=[];N=64
for j,r in enumerate([.51,.68,.86,1]):
    for i in range(N):
        a=i*math.tau/N
        verts.append((.335*r*math.cos(a),.01+.27*r*math.sin(a),2.392+.026*r*r*math.cos(a)**2-.026*r*r*max(0,-math.sin(a))))
        if j:faces.append(((j-1)*N+i,(j-1)*N+(i+1)%N,j*N+(i+1)%N,j*N+i))
brim=surface('Curled fedora brim',verts,faces,ivory,'Head');solid=brim.modifiers.new('Felt thickness','SOLIDIFY');solid.thickness=.012
bpy.context.view_layer.objects.active=brim;bpy.ops.object.modifier_apply(modifier=solid.name)
loft('Pinched fedora crown',[(2.391,.178,.143,.012),(2.435,.176,.14,.012),(2.51,.16,.132,.015),(2.56,.145,.12,.018),(2.57,.10,.085,.018),(2.545,.055,.07,.018)],ivory,'Head')
loft('Continuous gold hatband',[(2.405,.179,.144,.012),(2.415,.18,.145,.012),(2.442,.177,.142,.012),(2.447,.175,.14,.012)],gold,'Head')
ellipsoid('Hat ribbon knot',(-.175,-.013,2.427),(.013,.041,.02),gold,'Head',16,10)

# Join geometry into one draw mesh while retaining materials and bone groups.
bpy.ops.object.select_all(action='DESELECT')
for o in parts:o.select_set(True)
bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();mesh=bpy.context.object;mesh.name='LordVerity_SkinnedMesh'
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
mod=mesh.modifiers.new('Skin','ARMATURE');mod.object=rig;mesh.parent=rig
rig['asset_origin']='Original DCSMCRAFT reference recreation; not the original Horror Skunx or Sketchfab mesh.'
rig['reference']='https://www.youtube.com/watch?v=lhCPiauHI-g'

# In-place actions keep collision and player-owned movement separate from posing.
def make_action(name,seconds,pose):
    action=bpy.data.actions.new(name);rig.animation_data_create();rig.animation_data.action=action
    for frame in range(0,round(seconds*28)+1):
        bpy.context.scene.frame_set(frame)
        t=frame/28
        for b in rig.pose.bones:b.rotation_mode='XYZ';b.rotation_euler=(0,0,0);b.location=(0,0,0)
        bpy.context.view_layer.update()
        pose(t)
        for b in rig.pose.bones:
            b.keyframe_insert(data_path='rotation_euler',frame=frame)
            b.keyframe_insert(data_path='location',frame=frame)
    track=rig.animation_data.nla_tracks.new();track.name=name;track.strips.new(name,0,action);track.mute=True
    rig.animation_data.action=None

def arm_to(side,s,target):
    name='UpperArm.'+side;upper=rig.pose.bones[name];lower=rig.pose.bones['Forearm.'+side]
    shoulder=Vector(bone_defs[name][0]);hand=Vector(target)
    first=(Vector(bone_defs[name][1])-shoulder).length
    second=(Vector(bone_defs['Forearm.'+side][1])-Vector(bone_defs['Forearm.'+side][0])).length
    delta=hand-shoulder;distance=min(first+second-.001,max(.05,delta.length));axis=delta.normalized()
    along=(first*first-second*second+distance*distance)/(2*distance)
    outward=Vector((s,0,0));outward=(outward-axis*axis.dot(outward)).normalized()
    elbow=shoulder+axis*along+outward*math.sqrt(max(0,first*first-along*along))
    upper.matrix=Matrix.Translation(shoulder)@(elbow-shoulder).to_track_quat('Y','Z').to_matrix().to_4x4()
    bpy.context.view_layer.update()
    lower.matrix=Matrix.Translation(elbow)@(hand-elbow).to_track_quat('Y','Z').to_matrix().to_4x4()
    bpy.context.view_layer.update()
    palm=rig.pose.bones['Hand.'+side]
    palm.matrix=Matrix.Translation(hand)@Vector((s*.045,-.015,-.13)).to_track_quat('Y','Z').to_matrix().to_4x4()

def dance(t):
    beat=t*112/60;wave=math.sin(beat*math.pi);cycle=(beat%8)/8
    rig.pose.bones['Hips'].location.z=.025*math.sin(beat*math.tau)
    rig.pose.bones['Hips'].location.x=.018*wave
    rig.pose.bones['Hips'].rotation_euler.y=.11*wave
    rig.pose.bones['Spine'].rotation_euler.y=-.07*wave
    rig.pose.bones['Head'].rotation_euler.z=.06*wave
    bpy.context.view_layer.update()
    for side,s in [('L',-1),('R',1)]:
        phase=beat+(0 if s==-1 else 1);kick=max(0,math.sin(phase*math.pi))
        rig.pose.bones['Thigh.'+side].rotation_euler.x=-.42*kick
        rig.pose.bones['Thigh.'+side].rotation_euler.y=s*.08
        rig.pose.bones['Shin.'+side].rotation_euler.x=.22*kick
        rig.pose.bones['Foot.'+side].rotation_euler.x=-.18*kick
        clap=math.sin((beat%1)*math.pi) if cycle>.75 else 0
        hip=(s*.27,-.11,1.33);front=(s*(.15-.105*clap),-.32,1.67)
        def smooth(v):
            v=min(1,max(0,v));return v*v*(3-2*v)
        blend=smooth((cycle-.6875)*16)*(1-smooth((cycle-.9375)*16))
        target=tuple(hip[i]*(1-blend)+front[i]*blend for i in range(3))
        arm_to(side,s,target)

def idle(t):
    rig.pose.bones['Chest'].rotation_euler.x=.012*math.sin(t*math.pi)
    rig.pose.bones['Head'].rotation_euler.z=.016*math.sin(t*math.pi)
    for side,s in [('L',-1),('R',1)]:arm_to(side,s,(s*.31,-.02,1.19))

def bow(t):
    a=math.sin(min(1,t/2)*math.pi);rig.pose.bones['Spine'].rotation_euler.x=.52*a
    rig.pose.bones['Head'].rotation_euler.x=.20*a
    for side,s in [('L',-1),('R',1)]:arm_to(side,s,(s*.31,-.02,1.19))

make_action('Idle',2,idle);make_action('VerityDance',60/112*8,dance);make_action('Bow',2,bow)
for track in rig.animation_data.nla_tracks:track.mute=False
bpy.context.scene.frame_set(0)
for b in rig.pose.bones:b.rotation_euler=(0,0,0);b.location=(0,0,0)
out=ROOT/'public/models/verity';out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='DESELECT');mesh.select_set(True);rig.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out/'lord-verity.glb'),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_apply=False,export_extras=True)
triangles=sum(len(p.vertices)-2 for p in mesh.data.polygons)
(out/'model-info.json').write_text(json.dumps({'origin':'original reference recreation','triangles':triangles,'bones':len(bone_defs),'clips':['Idle','VerityDance','Bow'],'height':2.58,'reference':'https://sketchfab.com/3d-models/high-poly-model-lord-verity-8c39adaebb0e4f7aa6694b941caa7e10'},indent=2)+'\n')
print('VERITY_MODEL',triangles,'triangles',len(bone_defs),'bones')
