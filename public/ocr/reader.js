'use strict'
// Same RGB pipeline in the browser worker and the regression runner.
function sample(image,w,h,box){
 const {width:W,height:H,data}=image, n=w*h, pixels=new Float32Array(n*3)
 const mean=box?[.5,.5,.5]:[.485,.456,.406],sd=box?[.5,.5,.5]:[.229,.224,.225]
 const {x=W/2,y=H/2,len=W,size=H,angle=0}=box||{}
 const cs=Math.cos(angle),sn=Math.sin(angle)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const dx=((i+.5)/w-.5)*len,dy=((j+.5)/h-.5)*size
  const u=Math.max(0,Math.min(W-1.001,x+dx*cs-dy*sn-.5)),v=Math.max(0,Math.min(H-1.001,y+dx*sn+dy*cs-.5))
  const ix=u|0,iy=v|0,p=(iy*W+ix)*4,fx=u-ix,fy=v-iy
  for(let c=0;c<3;c++){
   const q=p+2-c,r=q+W*4
   const value=(data[q]*(1-fx)+data[q+4]*fx)*(1-fy)+(data[r]*(1-fx)+data[r+4]*fx)*fy
   pixels[c*n+j*w+i]=(value/255-mean[c])/sd[c]
  }
 }
 return new ort.Tensor('float32',pixels,[1,3,h,w])
}
// Recover oriented lines from the probability map and expand toward glyph edges.
function regions(map,w,h,W,H){
 const out=[],queue=new Int32Array(w*h),visited=new Uint8Array(w*h)
 for(let i=0;i<map.length;i++){
  if(visited[i]||map[i]<.28)continue
  let sum=0,x=0,y=0,xx=0,xy=0,yy=0,n=1
  queue[0]=i;visited[i]=1
  for(let j=0;j<n;j++){
   const p=queue[j],a=p%w,b=p/w|0
   sum+=map[p];x+=a;y+=b;xx+=a*a;xy+=a*b;yy+=b*b
   for(let k of [p-1,p+1,p-w,p+w])if(!visited[k]&&map[k]>=.28&&Math.abs(k%w-a)<=1){queue[n++]=k;visited[k]=1}
  }
  if(n<20||sum/n<.49)continue
  x/=n;y/=n;xx=xx/n-x*x;xy=xy/n-x*y;yy=yy/n-y*y
  const vert=yy>xx*1.7
  let angle=Math.atan2(2*xy,xx-yy)*.5
  if(vert&&angle<0)angle+=Math.PI
  if(Math.abs(angle-(vert?Math.PI/2:0))>.45)angle=vert?Math.PI/2:0
  const cs=Math.cos(angle),sn=Math.sin(angle)
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
  for(let j=0;j<n;j++){
   const p=queue[j],a=p%w-x,d=(p/w|0)-y,u=a*cs+d*sn,v=d*cs-a*sn
   l=Math.min(l,u);r=Math.max(r,u);b=Math.max(b,v);t=Math.min(t,v)
  }
  const len=r-l+1,size=b-t+1
  if(size<3||len<5)continue
  const pad=1.5*len*size/(len+size)
  const sx=W/w,sy=H/h
  out.push({x:(x+.5+(l+r)*cs/2-(t+b)*sn/2)*sx,y:(y+.5+(l+r)*sn/2+(t+b)*cs/2)*sy,
    len:(len+pad)*Math.hypot(cs*sx,sn*sy),size:(size+pad)*Math.hypot(sn*sx,cs*sy),
    angle:Math.atan2(sn*sy,cs*sx),vert,quality:sum/n})
 }
 return out.sort((a,b)=>b.size*b.quality-a.size*a.quality)
}
async function run(model,tensor){
 const outputs=await model.run({[model.inputNames[0]]:tensor})
 return outputs[model.outputNames[0]]
}
async function readLine(rec,dict,image,box){
 const w=Math.min(1024,Math.max(48,Math.round(48*box.len/box.size)))
 const {data,dims}=await run(rec,sample(image,w,48,box))
 const classes=dims[2]
 let last=0,text='',score=0,n=0
 for(let i=0;i<data.length;i+=classes){
  let best=i
  for(let j=i+1;j<i+classes;j++)if(data[j]>data[best])best=j
  const id=best-i
  if(id&&id!==last){text+=dict[id-1]||'';score+=data[best];n++}
  last=id
 }
 return {text:text.trim(),score:score/(n||1)}
}
async function readPage(image,models,progress=()=>{},limit=960){
 const {det,rec,dict}=models,{width:W,height:H}=image
 const size=a=>Math.max(32,Math.round(a*limit/Math.max(W,H)/32)*32)
 const w=size(W),h=size(H)
 const map=await run(det,sample(image,w,h))
 const boxes=regions(map.data,w,h,W,H).slice(0,80)
 // Inspect bands below tall vertical columns again at a larger scale.
 const vertical=boxes.filter(l=>l.vert&&l.len>l.size*3&&l.size>H*.022)
 if(vertical.length>=2){
  const top=Math.floor(H*.68),bottom=H-top
  const left=Math.max(0,Math.floor(Math.min(...vertical.map(b=>b.x))-W*.14))
  const right=Math.min(W,Math.ceil(Math.max(...vertical.map(b=>b.x))+W*.14))
  const band={width:right-left,height:bottom,data:new Uint8ClampedArray(4*(right-left)*bottom)}
  for(let y=top;y<H;y++)band.data.set(image.data.subarray((y*W+left)*4,(y*W+right)*4),(y-top)*band.width*4)
  const f=672/Math.max(band.width,bottom),bw=Math.max(32,32*Math.round(band.width*f/32)),bh=32*Math.round(bottom*f/32)
  const prob=await run(det,sample(band,bw,bh))
  for(const l of regions(prob.data,bw,bh,band.width,bottom)){
   l.x+=left;l.y+=top
   if(l.vert&&l.len>l.size*2&&l.y-l.len/2>top+4&&boxes.length<90)boxes.push(l)
  }
 }
 const lines=[]
 for(const box of boxes){
  progress(lines.length+1,boxes.length)
  const result=await readLine(rec,dict,image,box)
  lines.push({...box,...result})
 }
 // Widely spaced kana on covers can be split into several word boxes.
 for(const line of lines.filter(l=>!l.vert&&l.score>.65&&/^[ァ-ヿ・ー]{3,}$/.test(l.text))){
  const side=lines.filter(b=>b!==line&&!b.vert&&b.score>.45&&/[ァ-ヿ]/.test(b.text)&&Math.abs(b.y-line.y-(b.x-line.x)*Math.tan(line.angle))<line.size*.62&&b.size<line.size*1.55&&Math.abs(b.x-line.x)<.5*(line.len+b.len)+line.size*4)
  if(!side.length&&!line.text.includes('・'))continue
  const start=Math.min(...side.concat(line).map(b=>b.x-b.len/2))
  const base={...line}
  const x2=Math.max(...side.concat(line).map(b=>b.x+b.len/2))+line.size*.4
  for(const amount of [2.4,4.6]){
  const x1=start-base.size*amount
  const x=(x1+x2)/2
  const ext={...line,x,y:line.y+(x-line.x)*Math.tan(line.angle),len:x2-x1,size:base.size*1.3}
  const merged=await readLine(rec,dict,image,ext)
  if(merged.score>.69&&/^[ァ-ヿー・]+$/.test(merged.text)&&merged.text.includes(line.text.slice(-3))&&merged.text.length>line.text.length){
   Object.assign(line,ext,merged)
   for(const b of side)b.fragment=true
  }
  }
 }
 return lines.filter(l=>!l.fragment)
}
// A second, upright Japanese reader checks small kana, long vowels & initials.
function verticalStrip(image,box,zoom){
 const h=Math.round(80*box.len/box.size/zoom),w=80
 const {data}=sample(image,w,h,{...box,len:box.size*zoom,size:box.len,angle:box.angle-Math.PI/2})
 const out=new Uint8ClampedArray(4*100*(h+20)).fill(255)
 for(let i=0;i<w*h;i++){
  const p=4*((10+Math.floor(i/w))*100+10+i%w)
  out[p]=out[p+1]=out[p+2]=(data[w*h+i]+.8)*170
 }
 return {data:out,width:100,height:h+20}
}
async function inspectPage(image,models,progress){
 const lines=await readPage(image,models,progress)
 for(const l of lines.filter(l=>l.vert&&l.score>.45&&l.len>l.size*1.8&&/[ァ-ヶ]{2,}/.test(l.text)&&!/[訳編著]$/.test(l.text)).slice(0,8)){
  l.strips=[1.05,.9].map(z=>verticalStrip(image,l,z))
 }
 return lines
}

if(typeof self!=='undefined') {
 let models
 self.onmessage=async({data})=>{
  try{
   if(data.init){
    ort.env.wasm.numThreads=1
    const binary=URL.createObjectURL(new Blob([data.wasm],{type:'application/wasm'}))
    ort.env.wasm.wasmPaths={mjs:data.mjs,wasm:binary}
    const create=bytes=>ort.InferenceSession.create(bytes,{executionProviders:['wasm']})
    models={det:await create(data.det),rec:await create(data.rec),dict:data.dict.split(/\r?\n/).filter(Boolean)}
    URL.revokeObjectURL(binary)
    self.postMessage({ready:true})
   }else{
    const lines=await inspectPage(data.image,models,(step,total)=>self.postMessage({step,total}))
    self.postMessage({lines})
   }
  }catch(e){self.postMessage({error:String(e)})}
 }
}

