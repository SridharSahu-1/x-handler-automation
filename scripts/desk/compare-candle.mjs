import {execFileSync} from 'node:child_process'
const source=process.argv[2]
if(!source)throw Error('Provide the reference MP4')
const shots=[[9.3,12.1],[15.9,22],[32.5,34.6]]
const seconds=shots.reduce((sum,[start,end])=>sum+end-start,0)
const input=shots.flatMap(([start,end])=>['-ss',String(start),'-t',(end-start).toFixed(3),'-i',source,'-ss',String(start),'-t',(end-start).toFixed(3),'-i','samples/desk/candle-editor.mp4'])
const filters=shots.flatMap((_,i)=>[
 '['+(2*i)+':v]fps=60,scale=540:960,setsar=1,setpts=PTS-STARTPTS[ref'+i+']',
 '['+(2*i+1)+':v]fps=60,scale=540:960,setsar=1,setpts=PTS-STARTPTS[new'+i+']',
 '[ref'+i+'][new'+i+']hstack=inputs=2:shortest=1[v'+i+']',
 '['+(2*i+1)+':a]asetpts=PTS-STARTPTS[a'+i+']'
])
const title="drawtext=fontfile=/System/Library/Fonts/HelveticaNeue.ttc:fontcolor=white:fontsize=26:y=19"
filters.push(shots.map((_,i)=>'[v'+i+'][a'+i+']').join('')+'concat=n='+shots.length+':v=1:a=1[stack][audio]',
 '[stack]pad=1080:1024:0:64:color=0x0f1117,'+title+':x=270-text_w/2:text=Reference,'+title+':x=810-text_w/2:text=Revision[video]')
execFileSync('ffmpeg',['-v','error','-y',...input,'-filter_complex',filters.join(';'),'-map','[video]','-map','[audio]','-t',seconds.toFixed(3),'-pix_fmt','yuv420p','-c:v','libx264','-crf','17','-preset','veryfast','-c:a','aac','-movflags','+faststart','samples/desk/candle-reference-review.mp4'])
