import {keys} from './typing.mjs'
import {execFileSync} from 'node:child_process'
import {writeFileSync,existsSync} from 'node:fs'
import audio from '../../lib/video/audio.ts'
const temp='/private/tmp/threadscuts',vo=process.env.DESK_VOICE||'scripts/desk/narration.flac'
const events=[[.14,'pop'],[.29,'pop'],[.44,'swipe'],[1.49,'bad'],[3.56,'pop'],[3.79,'hop'],[4.29,'swipe'],[4.63,'ding'],[4.88,'ding'],[5.44,'ding'],[6.55,'swipe'],[7.07,'knock'],[7.48,'swipe'],[7.98,'ding'],[8.29,'swipe'],[10.27,'bad'],[11.53,'pop'],[11.54,'swipe'],[11.88,'hop'],[12.38,'swipe'],[12.54,'good'],[13.24,'swipe'],[13.95,'ding'],[14.2,'swipe'],[14.77,'hop'],[15.02,'good']]
const score=audio.soundtrack([{start:0},{start:8.36},{start:13.65,kind:'end'}],16,1,events.map(([at,sound])=>({at,sound})),{
 bpm:120,lead:'bell',chords:[[0,7,14],[-3,4,12],[-5,2,9],[-7,0,9]],melody:[12,null,19,null,24,19,null,null],kick:[0,2],hats:[],ending:[12,16,19,24]
})
// A short lower note on bottom-out and a lighter tick on release.
const samples=new DataView(score.buffer,score.byteOffset+44)
let seed=12345
const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648-1)
function tapAt(at,pitch,gain){
 const start=Math.round(at*44100)
 let last=0
 for(let j=0;j<2500;j++){
  const t=j/44100,n=noise()
  const click=(n-.62*last)*Math.exp(-t*820)
  last=n
  const phase=2*Math.PI*t*pitch
  const body=(.61*Math.sin(phase)+.26*Math.sin(phase*2.31)+.22*n)*Math.exp(-t*206)
  const offset=(start+j)*2,value=samples.getInt16(offset,true)+gain*(click+body)
  samples.setInt16(offset,Math.max(-32768,Math.min(32767,value)),true)
 }
}
for(const {at,key} of keys){
 const heavy=key==='return'||key==='cmd'
 const pitch=heavy?174:295+noise()*43
 tapAt(at,pitch,heavy?17600:11300)
 tapAt(at+.034,pitch*2.8,heavy?6700:4100)
}
for(let j=0;j<12;j++)tapAt(4.5+j*.054,580+noise()*52,4500)
writeFileSync(temp+'/score.wav',score)
for(let i=0;i<480;i++)if(!existsSync(temp+'/frames/'+String(i).padStart(4,'0')+'.jpg'))throw Error('Missing frame '+i)
const filter='[1:a]highpass=f=85,volume=20dB,acompressor=threshold=0.16:ratio=2:attack=10:release=90:makeup=1.4[vo];[2:a]volume=-8dB[bed];[vo][bed]amix=inputs=2:normalize=0,alimiter=limit=0.89:latency=1[a]'
execFileSync('ffmpeg',['-y','-v','error','-framerate','30','-i',temp+'/frames/%04d.jpg','-i',vo,'-i',temp+'/score.wav','-filter_complex',filter,'-map','0:v','-map','[a]','-c:v','libx264','-crf','16','-preset','fast','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','samples/desk/checkout-return.mp4'])
