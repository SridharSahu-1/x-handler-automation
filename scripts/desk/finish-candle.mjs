import {execFileSync} from 'node:child_process'
import {existsSync} from 'node:fs'
const source=process.argv[2]
if(!source)throw Error('Provide the reference MP4 for the timing track.')
const frames='/private/tmp/threadscuts/cinema/'
for(let i=0;i<3660;i++){
 if(!existsSync(frames+String(i).padStart(4,'0')+'.jpg'))throw Error('Missing frame '+i)
}
execFileSync('ffmpeg',['-y','-v','error','-framerate','60','-i',frames+'%04d.jpg',
 '-i',source,'-map','0:v','-map','1:a:0','-t','61','-c:v','libx264','-crf','16',
 '-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',
 'samples/desk/candle-spacing.mp4'])
