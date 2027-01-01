"""Extend the two short musical phrases with beat-aligned crossfades."""
import wave, numpy as np, subprocess as sp
from pathlib import Path
root=Path('/private/tmp/fivecuts')
for number,period,loops in [(1,2.667,3),(3,3.75,2)]:
 with wave.open(str(root/f'audio/{number}.wav')) as src:
  rate=src.getframerate()
  data=np.frombuffer(src.readframes(src.getnframes()),dtype='<i2').reshape(-1,2).astype(float)
  params=src.getparams()
 start=int(.18*rate)
 cut=start+round(period*rate)
 cross=round(.04*rate)
 piece=data[start:cut].copy()
 weight=np.linspace(0,1,cross)[:,None]
 piece[-cross:]=piece[-cross:]*(1-weight)+data[start-cross:start]*weight
 bed=np.concatenate([data[:start]]+[piece]*loops+[data[start:]])[:len(data)]
 with wave.open(str(root/f'bed{number}.wav'),'wb') as dst:
  dst.setparams(params)
  dst.writeframes(bed.astype('<i2').tobytes())
 video=next(Path('samples/directions').glob(f'0{number}*.mp4'))
 mix='[1:a]highpass=f=80,volume=19dB,acompressor=threshold=0.16:ratio=2:attack=10:release=90:makeup=1.4[vo];[2:a]volume=-8dB,afade=t=out:st=14:d=2[bed];[vo][bed]amix=inputs=2:normalize=0,alimiter=limit=0.89:latency=1[a]'
 target=root/video.name
 sp.run(['ffmpeg','-v','error','-y','-i',str(video),'-i',str(root/'audio/vo.wav'),'-i',str(root/f'bed{number}.wav'),'-filter_complex',mix,'-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',str(target)],check=True)
 target.replace(video)
