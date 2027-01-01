import {writeFileSync} from 'node:fs'
import {captions} from './candle-script.mjs'
const time=t=>new Date(Math.round(1000*t)).toISOString().slice(11,23).replace('.',',')
const srt=captions.map(([start,text],i)=>{
 const end=captions[i+1]?.[0]??61
 if(end<=start)throw Error('Check cue '+i)
 return [i+1,time(start)+' --> '+time(end),text,''].join('\n')
})
const script=captions.map(([,line])=>line).join(' ').replace(/([.?!]) /g,'$1\n\n')
writeFileSync('samples/desk/candle-reel.srt',srt.join('\n'))
writeFileSync('samples/desk/candle-script.txt',script+'\n')
