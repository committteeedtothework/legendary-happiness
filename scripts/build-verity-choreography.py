"""Author retargetable poses from the creator's MV and dance tutorial.

Times reference the supplied MP3. Its audio is 0.08 s later than the Facebook
video, measured by cross-correlation. This is hand-authored animation, not mocap.
Canonical coordinates: X right, Y up, Z forward. Hands use shoulder half-width,
hip-to-shoulder height and arm reach. Feet use hip half-width and leg length.
"""
import copy, json, math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BPM = 104
BEAT = 60 / BPM
OFFSET = .08
DURATION = 140.8058

def pose():
    return {'root':[0,0,0], 'hips':[0,0,0], 'torso':[0,0,0],
            'head':[0,0,0], 'hands':[[-1.05,.32,.16],[1.05,.32,.16]],
            'palms':[[0,-1,.12],[0,-1,.12]],
            'feet':[[-1,0,0],[1,0,0]], 'footPitch':[0,0],
            'jaw':.035, 'cane':0, 'lean':0}

def blend(a,b,u):
    if isinstance(a,dict):return {k:blend(a[k],b[k],u) for k in a}
    if isinstance(a,list):return [blend(v,w,u) for v,w in zip(a,b)]
    return a+(b-a)*u

def smooth(v):
    v=max(0,min(1,v));return v*v*(3-2*v)

def raw_core(t,origin):
    b=(t-origin)/BEAT;phase=b%8;p=pose()
    dip=(1-math.cos(b*math.tau))*.5
    p['root'][1]=-.045*dip;p['torso'][0]=.12
    p['head']=[-.05,.025*math.sin(b*math.pi),.09*math.sin(b*math.pi)]
    if phase<2:
        p['feet'][0]=[-.6,0,.22]
        p['root'][0]=.025*math.sin(b*math.pi)
        p['hips'][1]=.08*math.sin(b*math.pi)
        p['torso'][0]=.15+.05*dip
    elif phase<4:
        p['feet']=[[-.68,0,0],[.68,0,0]]
        p['hands']=[[-.62,.76+.055*math.sin(b*math.tau),.82],
                    [.62,.76+.055*math.sin(b*math.tau),.82]]
        p['palms']=[[0,-.8,.45],[0,-.8,.45]]
        p['torso'][0]=.10+.055*dip
    else:
        p['feet']=[[-.9,.21+.025*dip,.15],[1,0,.14]]
        p['hands']=[[-1.12,1.43,.27],[.62,.88,.91]]
        p['palms']=[[-.12,.95,.28],[0,-.25,1]]
        p['hips']=[.10*math.sin(b*math.tau),-.10,.035]
        p['root'][2]=.045*math.sin(b*math.tau)
        p['torso'][0]=.06-.04*math.sin(b*math.tau)
        p['head'][1]=.08
        if phase>7.1:
            q=pose();q['hands']=[[-.95,.72,.22],[.95,.72,.22]]
            q['torso'][2]=-.11;q['head'][1]=-.18
            p=blend(p,q,smooth((phase-7.1)/.7))
    # Round the phrase changes without erasing their clear silhouettes.
    return p

def core(t,origin):
    start=origin+math.floor((t-origin)/(BEAT*2))*BEAT*2
    p=raw_core(t,origin)
    return blend(raw_core(start-.001,origin),p,smooth((t-start)/.22)) if t-start<.22 else p

def gesture(kind,t):
    p=pose();b=t/BEAT;wave=math.sin(b*math.tau)
    p['root'][1]=-.012*(1-math.cos(b*math.tau))
    if kind=='hat':
        p['hands']=[[-1.28,.40,.12],[.60,1.47,.40]]
        p['palms']=[[0,-1,.1],[0,-.3,.95]]
        p['torso'][0]=.08;p['head']=[.20,-.12,-.04];p['cane']=1
    elif kind=='solo':
        p['hands']=[[-1.40,.42,.20],[1.25,.75+.18*wave,.60]]
        p['feet']=[[-1.2,max(0,-wave)*.10,.25*wave],[1.2,max(0,wave)*.10,-.25*wave]]
        p['hips'][1]=.35*math.sin(b*math.pi/2)
        p['torso']=[.20+.12*wave,0,.15*math.sin(b*math.pi)]
        p['head'][2]=-.12*math.sin(b*math.pi);p['cane']=1
    elif kind=='reach':
        p['hands']=[[-1.3,.43,.10],[.30,1.04,.94]]
        p['palms']=[[0,-1,.1],[0,-.18,1]]
        p['torso'][0]=.18;p['head'][0]=-.12;p['cane']=1
    elif kind=='spin':
        turn=math.tau*smooth((t-6.5)/(9.23-6.5))
        p['hips'][1]=turn;p['hands']=[[-1.4,.44,.22],[1.35,.95,.45]]
        p['cane']=1;p['torso'][0]=.16
        for foot in p['feet']:
            x,z=foot[0]*.12,foot[2]*.98
            foot[0]=(x*math.cos(turn)+z*math.sin(turn))/.12
            foot[2]=(-x*math.sin(turn)+z*math.cos(turn))/.98
    elif kind=='kneel':
        p['root']=[0,-.34,-.08]
        p['torso'][0]=.38;p['head'][0]=-.28
        p['hands']=[[-1.35,1.02,.62],[1.35,1.02,.62]]
        p['palms']=[[0,.6,.6],[0,.6,.6]]
        p['feet']=[[-1.25,0,.13],[1.25,0,.13]]
    elif kind=='drop':
        p['root'][1]=-.40;p['torso'][0]=.62;p['head'][0]=.18
        p['hands']=[[-1.0,.03,.58],[1.0,.03,.58]]
        p['palms']=[[0,-1,.1],[0,-1,.1]]
    elif kind=='shuffle':
        p['root'][1]=-.035;p['torso'][0]=.18;p['cane']=1
        p['hands']=[[-1.30,.44,.2],[.64,.60,.25]]
        p['feet']=[[-.75,max(0,wave)*.13,.22*wave],[.75,max(0,-wave)*.13,-.22*wave]]
        p['footPitch']=[-.18*max(0,wave),-.18*max(0,-wave)]
    elif kind=='lean':
        p['lean']=.42;p['cane']=1;p['head'][0]=-.15
        p['hands']=[[-1.4,.48,.14],[1.13,.36,-.08]]
        p['root'][1]=-.02
    elif kind=='recoil':
        p['lean']=-.18;p['head'][0]=-.10
        p['hands']=[[-1.2,.6,.5],[1.2,.6,.5]]
        p['palms']=[[0,.7,.6],[0,.7,.6]]
    elif kind=='offer':
        p['hands']=[[-1.25,.6,.40],[1.05,.95,.64]]
        p['palms']=[[-.2,.9,.4],[.2,.9,.4]]
        p['head'][0]=-.08;p['torso'][0]=.06
    elif kind=='question':
        p['hands']=[[-1.0,.5,.27],[.6,1.22,.63]]
        p['palms']=[[0,-.5,.4],[0,.8,.4]]
        p['head'][1]=.10*math.sin(t*2)
    elif kind=='dismiss':
        p['hands']=[[-1.0,.5,.20],[1.3,1.4,.35]]
        p['palms']=[[0,-.8,.1],[.6,.7,.2]]
        p['head'][1]=.30*math.sin(t*9)
    elif kind=='ow':
        p['hands']=[[-1.25,1.40,.45],[1.25,1.40,.45]]
        p['palms']=[[-.2,.9,.4],[.2,.9,.4]]
        p['torso'][0]=-.15;p['head'][0]=-.27;p['jaw']=.46
        p['feet']=[[-1.2,0,0],[1.2,0,0]]
    elif kind=='finish':
        p['hands']=[[-.55,.91,.47],[1.62,1.00,.30]]
        p['palms']=[[0,.25,1],[1,0,.2]]
        p['hips'][1]=-.14;p['head'][1]=.18
        p['feet']=[[-.7,0,.05],[.7,0,-.04]]
    return p

# The official MV's filmed poses, including the solo passages and dialogue.
# During close-up/reaction cutaways the last readable full-body gesture is held.
SECTIONS=[
 (0,3.46,'hat','intro'),(3.46,6.5,'solo','core'),(6.5,9.23,'spin','core'),
 (9.23,12.69,'reach','core'),(12.69,13.85,'ow','ow'),
 (13.85,16.15,'reach','kneel'),(16.15,22.0,'offer','recoil'),
 (22.0,24.8,'hat','drop'),(24.8,31.15,'offer','question'),
 (31.15,40.38,'core','core'),(40.38,45.0,'shuffle','core'),
 (45.0,49.62,'lean','recoil'),(49.62,51.92,'ow','ow'),
 (51.92,54.23,'offer','question'),(54.23,58.85,'reach','drop'),
 (58.85,62.31,'lean','recoil'),(62.31,68.08,'reach','question'),
 (68.08,86.54,'core','core'),(86.54,90.0,'offer','offer'),
 (90.0,94.62,'offer','question'),(94.62,98.08,'lean','recoil'),
 (98.08,103.85,'dismiss','question'),(103.85,108.46,'ow','core'),
 (108.46,113.08,'dismiss','question'),(113.08,122.31,'core','core'),
 (122.31,126.92,'ow','ow'),(126.92,131.54,'core','core'),
 (131.54,133.85,'ow','ow'),(133.85,140.81,'finish','finish')]

def at(t,track):
    movie=max(0,t-OFFSET)
    section=next((s for s in SECTIONS if s[0]<=movie<s[1]),SECTIONS[-1])
    start,end,lord,player=section;kind=lord if track=='lord' else player
    origins={3.46:3.46,9.23:3.46,31.15:31.15,40.38:31.15,
             68.08:68.08,103.85:103.85,113.08:113.08,126.92:126.92}
    p=core(movie,origins.get(start,start)) if kind=='core' else gesture(kind,movie)
    if track=='lord' and kind not in ['hat','intro']:
        p['jaw']=max(p['jaw'],.065+.085*max(0,math.sin(movie*14.5)))
    # Ease across editorial cuts rather than teleporting limbs on stage.
    if start>0 and movie-start<.20:
        before=at(max(0,start+OFFSET-.001),track)
        p=blend(before,p,smooth((movie-start)/.20))
    return p

out=ROOT/'src/verity-choreography-data.json'
frames=[];fps=14
for i in range(math.ceil(DURATION*fps)+1):
    t=min(DURATION,i/fps)
    frames.append({'time':round(t,6),'lord':at(t,'lord'),'player':at(t,'player')})
def rounded(x):
    if isinstance(x,dict):return {k:rounded(v) for k,v in x.items()}
    if isinstance(x,list):return [rounded(v) for v in x]
    return round(x,5) if isinstance(x,float) else x
data={'version':2,'bpm':BPM,'duration':DURATION,'audioOffset':OFFSET,
      'origin':'Hand-authored retargeting of the creator music video and tutorial',
      'sources':[
        'https://www.facebook.com/RealHorrorSkunx/videos/lord-verity-master-of-humanity-song-verity/1590571452522578/',
        'https://www.facebook.com/RealHorrorSkunx/videos/lord-verity-dance-tutorial-lordverity-verity/1112768507907187/'],
      'sections':[{'start':s+OFFSET,'end':e+OFFSET,'lord':l,'player':p} for s,e,l,p in SECTIONS],
      'frames':frames}
out.write_text(json.dumps(rounded(data),separators=(',',':'))+'\n')
print('Authored',len(frames),'shared timeline samples at',BPM,'BPM')
