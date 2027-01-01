from pathlib import Path
import subprocess as sp
root=Path('/private/tmp/fivecuts')
for name, shots in {
 'film':[(6330779,1,89,.32),(5793135,7,59,.72),(7989703,4,51,.86),(4443247,0,44,.68),(6330779,5,56,.25),(7989703,9,55,.61),(5793135,1,50,.8),(6330779,8,76,.42)],
 'report':[(7989703,2,90,.72),(4523126,0,112,.66),(6330779,1,76,.24),(7989703,6,76,.8),(4443247,0,57,.55),(4523126,1,69,.51)]
}.items():
 if name=='report' and (root/'report.mp4').exists():continue
 files=[]
 for i,(clip,start,frames,center) in enumerate(shots):
  dest=root/f'{name}{i}.mp4'
  video='fps=30,scale=-2:1280,crop=720:1280:(iw-ow)*'+str(center)+':0'
  if name=='film':
   video+=',eq=contrast=1.06:brightness=0.01:saturation=0.81,colorbalance=rs=-0.04:gs=0.015:bs=0.055:rh=0.12:bh=-0.06,vignette=PI/5.6'
  else:
   video+=',hue=s=0,eq=contrast=1.25:brightness=-0.08'
  sp.run(['ffmpeg','-y','-v','error','-ss',str(start),'-i',str(root/f'{clip}.mp4'),'-vf',video,'-frames:v',str(frames),'-an','-preset','veryfast','-crf','16',str(dest)],check=True)
  files.append("file '"+dest.name+"'")
 (root/f'{name}.txt').write_text('\n'.join(files))
 sp.run(['ffmpeg','-y','-v','error','-f','concat','-i',str(root/f'{name}.txt'),'-c','copy',str(root/f'{name}.mp4')],check=True)
