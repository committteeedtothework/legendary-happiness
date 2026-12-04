"""Add an original deform rig/animation to the supplied sebyseb mesh; Blender 4.x."""
from pathlib import Path
import bpy,math,json,hashlib
from mathutils import Vector,Matrix
root=Path(__file__).resolve().parents[1];folder=root/'public/models/biolizard'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(folder/'biolizard-source.glb'))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
# Normalize the original mesh in world space. No remeshing, subdivisions or UV edits.
for o in meshes:
 world=o.matrix_world.copy();o.parent=None;o.matrix_world=Matrix.Identity(4)
 for v in o.data.vertices:
  p=world@v.co;v.co=((p.x-.182)*.49,p.y*.49,(p.z+1.378685)*.49)
 for p in o.data.polygons:p.use_smooth=True
for o in list(bpy.context.scene.objects):
 if o.type!='MESH':bpy.data.objects.remove(o,do_unlink=True)
arm=bpy.data.armatures.new('BiolizardArticulation');rig=bpy.data.objects.new('BiolizardRig',arm);bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True);bpy.ops.object.mode_set(mode='EDIT')
bones={}
def bone(name,head,tail,parent=None):
 b=arm.edit_bones.new(name);b.head=head;b.tail=tail
 if parent:b.parent=bones[parent]
 bones[name]=b
bone('Root',(0,0,0),(0,0,1))
bone('Body',(0,0,2),(0,0,5),'Root')
bone('Neck',(0,-6,3.7),(0,-12,3),'Body')
bone('Head',(0,-12,3),(0,-19,2.7),'Neck')
bone('Jaw',(0,-13.5,1.9),(0,-20,1.4),'Head')
bone('LifeSupport',(0,0,6),(0,0,8.7),'Body')
for i in range(6):bone('Tail'+str(i+1),(0,4+i*2,2.7-i*.37),(0,6+i*2,2.33-i*.37),'Body' if i==0 else 'Tail'+str(i))
for side,sign in [('L',-1),('R',1)]:
 for label,y,d in [('Front',-4.5,-1),('Rear',3.5,1)]:
  hip=(sign*4.5,y,3.8);knee=(sign*6.3,y+d*1.7,1.8);foot=(sign*7.2,y+d*3,.35)
  bone(label+side,hip,knee,'Root');bone(label+'Foot'+side,knee,foot,label+side)
bpy.ops.object.mode_set(mode='OBJECT')
def smooth(a,b,x):
 t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def distance(p,a,b):
 d=b-a;t=max(0,min(1,(p-a).dot(d)/d.length_squared));return (p-(a+d*t)).length
for o in meshes:
 groups={n:o.vertex_groups.new(name=n) for n in bones}
 for v in o.data.vertices:
  x,y,z=v.co;w={'Body':1.0}
  if y<-6:
   neck=smooth(6,12,-y)
   w={'Body':1-neck,'Neck':neck}
   head=smooth(10,14,-y);w={k:value*(1-head) for k,value in w.items()};w['Head']=head
   jaw=smooth(13,16,-y)*(1-smooth(1.5,2.7,z))
   if o.data.materials[0].name.startswith('Tex_0040'):jaw=1
   w={k:value*(1-jaw) for k,value in w.items()};w['Jaw']=jaw
  if y>4:
   mix=smooth(4,7,y);f=max(0,min(5,(y-4)/2));i=int(f);t=f-i
   w={'Body':1-mix,'Tail'+str(i+1):mix*(1-t)}
   if i<5:w['Tail'+str(i+2)]=mix*t
  leg=smooth(3.8,5.7,abs(x))*(1-smooth(3.4,5,z))
  if leg>0 and -11<y<10:
   side='L' if x<0 else 'R';label='Front' if y<-1 else 'Rear';n=label+side;f=label+'Foot'+side
   blend=1-smooth(.8,2.6,z);w={k:value*(1-leg) for k,value in w.items()};w[n]=leg*(1-blend);w[f]=leg*blend
  if o.data.materials[0].name.startswith(('Tex_0036','Tex_0037','Tex_0038','Tex_0039')):w={'LifeSupport':1}
  total=sum(w.values())
  for n,value in w.items():
   if value>.00001:groups[n].add([v.index],value/total,'REPLACE')
 mod=o.modifiers.new('Supplied mesh articulation','ARMATURE');mod.object=rig;o.parent=rig;o.matrix_parent_inverse=Matrix.Identity(4)
rig.animation_data_create();bpy.context.scene.render.fps=24
for name,duration in [('Idle',3),('Chase',1.6),('Barrage',1.4),('Exposed',2.2),('Hurt',1),('Defeat',6.5)]:
 action=bpy.data.actions.new(name);rig.animation_data.action=action
 for frame in range(round(duration*24)+1):
  t=frame/24;phase=t/duration*math.tau
  for p in rig.pose.bones:p.rotation_mode='XYZ';p.rotation_euler=(0,0,0);p.location=(0,0,0);p.scale=(1,1,1)
  rig.pose.bones['Body'].scale=(1+math.sin(phase)*.004,1+math.sin(phase)*.012,1+math.sin(phase)*.004)
  rig.pose.bones['Neck'].rotation_euler.x=math.sin(phase)*.025
  rig.pose.bones['Head'].rotation_euler.x=math.sin(phase+.5)*.035
  rig.pose.bones['Jaw'].rotation_euler.x=.02+(.13 if name=='Exposed' else .025)*(1+math.sin(phase*2))
  if name=='Barrage':rig.pose.bones['Jaw'].rotation_euler.x=.22+.13*math.sin(phase*2);rig.pose.bones['Head'].rotation_euler.x=-.04+math.sin(phase*2)*.04
  if name=='Hurt':
   bump=math.sin(math.pi*min(1,t/duration));rig.pose.bones['Neck'].rotation_euler.x=-bump*.16;rig.pose.bones['Head'].rotation_euler.x=-bump*.17;rig.pose.bones['Jaw'].rotation_euler.x=bump*.35
  for i in range(6):
   tail=rig.pose.bones['Tail'+str(i+1)];tail.rotation_euler.x=-.5 if i==0 else -.22 if i==1 else 0;tail.rotation_euler.z=math.sin(phase-i*.55)*(.055 if name=='Chase' else .025)*(i+1)/3
  for side,sign in [('L',-1),('R',1)]:
   for label,offset in [('Front',0),('Rear',math.pi)]:
    movement=math.sin(phase+offset+(0 if side=='L' else math.pi))*(.065 if name=='Chase' else .012)
    rig.pose.bones[label+side].rotation_euler.x=movement
    rig.pose.bones[label+'Foot'+side].rotation_euler.x=-movement*.6
  if name=='Defeat':
   # Final blow -> raised roar/recoil -> knees give way -> impact -> machinery settles.
   recoil=math.sin(math.pi*min(1,t/.9));fall=smooth(.9,2.5,t)
   shudder=math.sin(t*21)*math.exp(-max(0,t-2.5)*3)*smooth(2.4,2.55,t)
   body=rig.pose.bones['Body'];body.scale=(1,1,1);body.location.y=-.4*fall
   body.rotation_euler.z=.065*fall+shudder*.018
   body.rotation_euler.x=-.025*recoil
   rig.pose.bones['Neck'].rotation_euler.x=-.17*recoil+.01*fall
   rig.pose.bones['Head'].rotation_euler.x=-.16*recoil+.005*fall
   rig.pose.bones['Head'].rotation_euler.z=math.sin(t*9)*.06*(1-smooth(.8,3.3,t))
   rig.pose.bones['Jaw'].rotation_euler.x=.025+.32*recoil+.08*(1-smooth(1.2,4,t))
   rig.pose.bones['LifeSupport'].rotation_euler.z=shudder*.035
   for i in range(6):
    tail=rig.pose.bones['Tail'+str(i+1)]
    tail.rotation_euler.z=math.sin(t*6-i*.5)*.1*(i+1)/6*(1-smooth(1,4.5,t))
   for side,sign in [('L',-1),('R',1)]:
    rig.pose.bones['Front'+side].rotation_euler.x=.18*fall
    rig.pose.bones['FrontFoot'+side].rotation_euler.x=-.24*fall
    rig.pose.bones['Rear'+side].rotation_euler.x=-.09*fall
    rig.pose.bones['RearFoot'+side].rotation_euler.x=.12*fall
  for p in rig.pose.bones:
   p.keyframe_insert('rotation_euler',frame=frame);p.keyframe_insert('scale',frame=frame);p.keyframe_insert('location',frame=frame)
 track=rig.animation_data.nla_tracks.new();track.name=name;strip=track.strips.new(name,0,action);strip.action_frame_start=0;strip.action_frame_end=round(duration*24)
rig.animation_data.action=None
for track in rig.animation_data.nla_tracks:track.mute=True
for p in rig.pose.bones:p.rotation_euler=(0,0,0);p.location=(0,0,0);p.scale=(1,1,1)
bpy.context.scene.frame_set(0)
# glTF exports actions, keeping the source's embedded textures/materials.
bpy.ops.export_scene.gltf(filepath=str(folder/'biolizard-rigged.glb'),export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_skins=True,export_yup=True,export_materials='EXPORT')
info={'sourceSHA256':hashlib.sha256((folder/'biolizard-source.glb').read_bytes()).hexdigest(),'riggedSHA256':hashlib.sha256((folder/'biolizard-rigged.glb').read_bytes()).hexdigest(),'bones':len(bones),'sourceMeshes':len(meshes),'sourceVertices':sum(len(o.data.vertices) for o in meshes),'triangles':sum(len(o.data.polygons) for o in meshes),'animationClips':['Idle','Chase','Barrage','Exposed','Hurt','Defeat'],'geometryAndUVPreserved':True,'author':'sebyseb','license':'CC BY 4.0'}
(folder/'model-info.json').write_text(json.dumps(info,indent=2)+'\n');print(info)
