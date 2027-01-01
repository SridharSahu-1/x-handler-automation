import {createServer} from 'node:http'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright')
const candle=process.env.DESK_CUT==='candle'
const dir='/private/tmp/threadscuts/'+(candle?'cinema':'frames')
await mkdir(dir,{recursive:true})
const routes={'/popups.mjs':'scripts/desk/popups.mjs','/hardware.mjs':'scripts/desk/hardware.mjs','/walnut.png':'scripts/desk/walnut.png','/products.png':'scripts/desk/products.png','/candle-script.mjs':'scripts/desk/candle-script.mjs','/candle.mjs':'scripts/desk/candle.mjs','/optics.mjs':'scripts/desk/optics.mjs','/typing.mjs':'scripts/desk/typing.mjs','/scene.mjs':'scripts/desk/scene.mjs','/three.js':'node_modules/three/build/three.module.js','/three.core.js':'node_modules/three/build/three.core.js','/round.js':'node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'}
const server=createServer(async(req,res)=>{
 if(req.url==='/favicon.ico'){res.writeHead(204);return res.end()}
 if(req.url==='/')return res.end('<script type="importmap">{"imports":{"three":"/three.js"}}</script><script type="module" src="/'+(candle?'candle':'scene')+'.mjs" ></script>')
 if(!routes[req.url]){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',req.url.endsWith('.png')?'image/png':'text/javascript');res.end(await readFile(routes[req.url]))
})
server.listen(0,'127.0.0.1')
await new Promise(r=>server.once('listening',r))
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})
try{
 const page=await browser.newPage()
 page.on('pageerror',e=>console.error(e.message))
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200))})
 await page.goto('http://127.0.0.1:'+server.address().port)
 await page.waitForFunction(cut=>cut?window.candleReady:window.frame!==undefined,candle,{timeout:30000})
 const frames=process.argv.length>2?process.argv.slice(2).map(Number):Array.from({length:candle?3660:480},(_,i)=>i)
 for(const i of frames){
 const data=await page.evaluate(t=>window.frame(t),i/(candle?60:30))
 await writeFile(dir+'/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(data.split(',')[1],'base64'))
 if(i%60===0)console.log(i,new Date().toISOString())
 }
}finally{server.close();server.closeAllConnections();await browser.close()}
