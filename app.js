import { Txt2ImgWorkerClient } from "web-txt2img";
import { env, pipeline } from "@xenova/transformers";

env.allowLocalModels = false;
env.allowRemoteModels = true;
env.remoteHost = "https://huggingface.co/";
env.remotePathTemplate = "{model}/resolve/{revision}/";
env.useBrowserCache = true;

(() => {
"use strict";
const $=id=>document.getElementById(id), levels={easy:180,normal:120,hard:75,expert:45};
const ideas=["A sleepy orange cat wearing a tiny astronaut helmet on the moon","A magical treehouse built inside a giant glowing mushroom","A friendly robot watering flowers in a sunny garden","A tiny dragon curled up inside a teacup","A colourful underwater castle surrounded by jellyfish","A fox wearing a scarf walking through a snowy village","A floating island with a waterfall and a little cottage","A cheerful dinosaur riding a skateboard through a city"];
let difficulty="easy",referenceImage=null,referenceUrl="",timerId=null,remaining=180,drawing=false,roundStarted=false,activeTool="pen",strokes=0,undoStack=[],redoStack=[];
const canvas=$("drawCanvas"),ctx=canvas.getContext("2d",{willReadFrequently:true}),referenceStage=$("referenceStage");
function showError(m){$("setupError").textContent=m}function clearError(){$("setupError").textContent=""}
function setReference(src){const img=new Image();img.onload=()=>{referenceImage=img;referenceUrl=src;referenceStage.innerHTML="";img.alt="Perchance AI generated reference";referenceStage.appendChild(img);$("downloadReference").disabled=false;$("beginDrawingBtn").disabled=false};img.onerror=()=>showError("Could not open that image. Try saving it as PNG or JPEG.");img.src=src}
function fmt(s){return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0")}
function updateTimer(){$("timer").textContent=fmt(remaining);$("timer").parentElement.classList.toggle("urgent",remaining<=15)}
function snapshot(){undoStack.push(canvas.toDataURL("image/png"));if(undoStack.length>35)undoStack.shift();redoStack=[];updateUndoRedo()}
function restore(src){const im=new Image();im.onload=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0)};im.src=src}
function updateUndoRedo(){for(const [id,ok] of [["undoBtn",undoStack.length],["redoBtn",redoStack.length]]){$(id).disabled=!ok;$(id).style.opacity=ok?"1":".4"}}
function clearCanvas(){ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);strokes=0;$("strokeStatus").textContent="0 strokes";$("canvasPlaceholder").style.display="grid"}
async function startRound(){clearError();if(!$("promptInput").value.trim()){showError("Add an image idea first, or use Random idea.");$("promptInput").focus();return} const generated=await generateLocalReference($("promptInput").value.trim()); if(!generated)return;$("challengePanel").classList.remove("hidden");$("resultsPanel").classList.add("hidden");$("setupPanel").classList.add("hidden");$("challengePanel").scrollIntoView({behavior:"smooth",block:"start"});remaining=levels[difficulty];roundStarted=false;updateTimer();clearCanvas();undoStack=[];redoStack=[];updateUndoRedo();if(timerId)clearInterval(timerId);timerId=null;$("beginDrawingBtn").disabled=!referenceImage;$("beginDrawingBtn").textContent="START TIMER & DRAW";$("submitBtn").disabled=true;$("endBtn").disabled=true}
function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height}}
function startDraw(e){if($("challengePanel").classList.contains("hidden")||!roundStarted||remaining<=0)return;e.preventDefault();snapshot();drawing=true;const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle=activeTool==="eraser"?"#fff":$("brushColor").value;ctx.lineWidth=Number($("brushSize").value)*(canvas.width/canvas.clientWidth);ctx.lineTo(p.x+.01,p.y+.01);ctx.stroke();$("canvasPlaceholder").style.display="none";try{canvas.setPointerCapture(e.pointerId)}catch(_){}}
function moveDraw(e){if(!drawing)return;e.preventDefault();const p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke()}
function endDraw(){if(!drawing)return;drawing=false;ctx.closePath();strokes++;$("strokeStatus").textContent=strokes+" stroke"+(strokes===1?"":"s")}
function selectedMime(){const v=$("downloadFormat").value;return v==="jpeg"?"image/jpeg":v==="webp"?"image/webp":"image/png"}function selectedExt(){return $("downloadFormat").value}function exportDrawing(type=selectedMime(),quality=.92){const out=document.createElement("canvas");out.width=canvas.width;out.height=canvas.height;const c=out.getContext("2d");c.fillStyle="#fff";c.fillRect(0,0,out.width,out.height);c.drawImage(canvas,0,0);return out.toDataURL(type,quality)}function exportReference(type=selectedMime(),quality=.92){const out=document.createElement("canvas");out.width=referenceImage.naturalWidth||referenceImage.width;out.height=referenceImage.naturalHeight||referenceImage.height;const c=out.getContext("2d");c.fillStyle="#fff";c.fillRect(0,0,out.width,out.height);c.drawImage(referenceImage,0,0,out.width,out.height);return out.toDataURL(type,quality)}
function download(data,name){const a=document.createElement("a");a.href=data;a.download=name;document.body.appendChild(a);a.click();a.remove()}
function features(source){
 const w=72,h=72,el=document.createElement("canvas");el.width=w;el.height=h;
 const x=el.getContext("2d",{willReadFrequently:true});x.fillStyle="#fff";x.fillRect(0,0,w,h);x.drawImage(source,0,0,w,h);
 const d=x.getImageData(0,0,w,h).data,lum=new Float32Array(w*h),edge=new Float32Array(w*h),occ=new Float32Array(w*h),cells=new Float32Array(8*8*3),cellCount=new Float32Array(64),hist=new Float32Array(12);
 for(let i=0;i<w*h;i++){const k=i*4,r=d[k],g=d[k+1],b=d[k+2];lum[i]=(r*.2126+g*.7152+b*.0722)/255;const sat=Math.max(r,g,b)-Math.min(r,g,b);occ[i]=lum[i]<.88||sat>32?1:0;const cx=Math.min(7,Math.floor((i%w)/9)),cy=Math.min(7,Math.floor(Math.floor(i/w)/9)),ci=cy*8+cx;cells[ci*3]+=r/255;cells[ci*3+1]+=g/255;cells[ci*3+2]+=b/255;cellCount[ci]++;const hue=(Math.atan2(Math.sqrt(3)*(g-b),2*r-g-b)+Math.PI)/(2*Math.PI);hist[Math.min(5,Math.floor(hue*6))]++;hist[6+(sat>48?1:0)]++}
 for(let i=0;i<64;i++)if(cellCount[i])for(let k=0;k<3;k++)cells[i*3+k]/=cellCount[i];
 for(let y=1;y<h-1;y++)for(let xx=1;xx<w-1;xx++){const i=y*w+xx,gx=lum[i+1]-lum[i-1],gy=lum[i+w]-lum[i-w];edge[i]=Math.min(1,Math.hypot(gx,gy)*3)}
 const sum=hist.reduce((s,v)=>s+v,0)||1;for(let i=0;i<hist.length;i++)hist[i]/=sum;
 return{lum,edge,occ,cells,hist};
}
function scoreFeatures(a,b){
 const mean=(x,y)=>{let d=0;for(let i=0;i<x.length;i++)d+=Math.abs(x[i]-y[i]);return d/x.length};
 const lum=1-mean(a.lum,b.lum),edges=1-mean(a.edge,b.edge),occupancy=1-mean(a.occ,b.occ);
 let colour=0;for(let i=0;i<a.cells.length;i++)colour+=Math.abs(a.cells[i]-b.cells[i]);colour=1-colour/a.cells.length;
 let hist=0;for(let i=0;i<a.hist.length;i++)hist+=Math.abs(a.hist[i]-b.hist[i]);hist=1-hist/2;
 // Local spatial colour and occupied-shape agreement prevent a random scribble from receiving a high score.
 const raw=Math.max(0,Math.min(1,.20*lum+.28*edges+.24*occupancy+.20*colour+.08*hist));
 const blank=b.occ.reduce((s,v)=>s+v,0)/b.occ.length;
 const ref=a.occ.reduce((s,v)=>s+v,0)/a.occ.length;
 const coveragePenalty=blank<Math.max(.015,ref*.12)?0.45:1;
 return Math.round(raw*coveragePenalty*100);
}
let clipExtractorPromise=null,clipExtractorDevice="wasm";
async function getClipExtractor(){
 if(clipExtractorPromise)return clipExtractorPromise;
 clipExtractorPromise=(async()=>{
  if(navigator.gpu){
   try{clipExtractorDevice="webgpu";return await pipeline("image-feature-extraction","Xenova/clip-vit-base-patch32",{device:"webgpu"})}
   catch(err){console.warn("CLIP WebGPU unavailable; falling back to WASM",err)}
  }
  clipExtractorDevice="wasm";
  return await pipeline("image-feature-extraction","Xenova/clip-vit-base-patch32",{device:"wasm"});
 })();
 try{return await clipExtractorPromise}catch(err){clipExtractorPromise=null;throw err}
}
function cosineSimilarity(a,b){
 const x=a.data||a,y=b.data||b;if(!x||!y||x.length!==y.length)throw new Error("The AI model returned incompatible image embeddings.");
 let dot=0,nx=0,ny=0;for(let i=0;i<x.length;i++){dot+=x[i]*y[i];nx+=x[i]*x[i];ny+=y[i]*y[i]}
 return dot/(Math.sqrt(nx)*Math.sqrt(ny)||1);
}
async function compareImagesWithAI(){
 const status=$("microcopyStatus");if(status)status.textContent="Loading CLIP vision model for AI comparison…";
 const extractor=await getClipExtractor();
 if(status)status.textContent="AI is analysing both images…";
 const referenceFeatures=await extractor(referenceImage,{pool:true});
 const drawingFeatures=await extractor(canvas,{pool:true});
 const similarity=cosineSimilarity(referenceFeatures,drawingFeatures);
 // CLIP cosine scores are not percentages. Calibrate a transparent display range
 // so unrelated images stay low while close visual/semantic matches score higher.
 const score=Math.round(Math.max(0,Math.min(100,(similarity-0.12)/0.48*100)));
 return{score,raw:similarity,device:clipExtractorDevice};
}
async function finishRound(timeUp=false){
 if(timerId){clearInterval(timerId);timerId=null}drawing=false;roundStarted=false;
 if(!referenceImage){$("challengePanel").classList.add("hidden");$("setupPanel").classList.remove("hidden");showError("Generate a challenge or import a reference image before submitting. Your round has been paused.");return}
 const drawingUrl=exportDrawing();
 $("challengePanel").classList.add("hidden");$("resultsPanel").classList.remove("hidden");
 $("resultReference").src=referenceUrl;$("resultDrawing").src=drawingUrl;
 $("scoreValue").textContent="…";$("scoreRing").style.borderColor="#a78bfa";$("scoreValue").style.color="#a78bfa";
 $("resultKicker").textContent="✦ AI COMPARISON";$("resultTitle").textContent="Analysing your drawing…";
 $("resultDescription").textContent="A vision model is comparing the reference and your drawing. The first comparison downloads the model.";
 $("microcopyStatus").textContent="Loading AI vision model…";
 $("saveOriginal").onclick=()=>download(exportReference(),"sketchrush-reference."+selectedExt());
 $("saveDrawing").onclick=()=>download(exportDrawing(),"sketchrush-drawing."+selectedExt());
 $("resultsPanel").scrollIntoView({behavior:"smooth",block:"start"});
 try{
  const result=await compareImagesWithAI(),score=result.score;
  $("scoreValue").textContent=score+"%";$("scoreRing").style.borderColor=score>=50?"#75e5ae":"#ff799c";$("scoreValue").style.color=score>=50?"#75e5ae":"#ff799c";
  $("resultKicker").textContent=score>=50?"✦ AI MATCH":"AI MATCH RESULT";
  $("resultTitle").textContent=score>=50?"Strong match!":"Keep practising!";
  $("resultDescription").textContent=(timeUp?"Time ran out. ":"")+(score>=50?"The AI found a good visual match.":"The AI found a weaker match. Try matching the main subject, silhouette and key colours.");
  $("microcopyStatus").textContent="Compared with CLIP image embeddings ("+result.device.toUpperCase()+"). This is an AI similarity estimate, not a perfect artistic judgement.";
 }catch(err){
  console.error("AI image comparison failed:",err);
  $("scoreValue").textContent="—";$("scoreRing").style.borderColor="#ff799c";$("scoreValue").style.color="#ff799c";
  $("resultKicker").textContent="AI COMPARISON UNAVAILABLE";$("resultTitle").textContent="Couldn't analyse the images";
  $("resultDescription").textContent="The AI vision model could not load or run. Check your internet connection and browser memory, then try again.";
  $("microcopyStatus").textContent="AI comparison failed: "+(err?.message||"unknown error")+". No non-AI score has been substituted.";
 }
}
$("randomPrompt").addEventListener("click",()=>{$("promptInput").value=ideas[Math.floor(Math.random()*ideas.length)];clearError()});
document.querySelectorAll(".difficulty").forEach(b=>b.addEventListener("click",()=>{difficulty=b.dataset.level;document.querySelectorAll(".difficulty").forEach(x=>x.classList.toggle("active",x===b))}));
$("startBtn").addEventListener("click",startRound);$("referenceUpload").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0];if(!f)return;if(!f.type.startsWith("image/")){showError("Please choose an image file.");return}const r=new FileReader();r.onload=()=>{setReference(r.result);clearError()};r.readAsDataURL(f)});
$("downloadReference").addEventListener("click",()=>{if(referenceImage)download(exportReference(),"sketchrush-reference."+selectedExt())});$("beginDrawingBtn").addEventListener("click",()=>{if(!referenceImage||roundStarted)return;roundStarted=true;$("beginDrawingBtn").disabled=true;$("beginDrawingBtn").textContent="DRAWING LIVE";$("submitBtn").disabled=false;$("endBtn").disabled=false;timerId=setInterval(()=>{remaining--;updateTimer();if(remaining<=0)finishRound(true)},1000)});$("endBtn").addEventListener("click",()=>finishRound(false));$("submitBtn").addEventListener("click",()=>finishRound(false));
$("againBtn").addEventListener("click",()=>{$("resultsPanel").classList.add("hidden");$("setupPanel").classList.remove("hidden");$("setupPanel").scrollIntoView({behavior:"smooth",block:"start"})});
canvas.addEventListener("pointerdown",startDraw);canvas.addEventListener("pointermove",moveDraw);canvas.addEventListener("pointerup",endDraw);canvas.addEventListener("pointercancel",endDraw);canvas.addEventListener("pointerleave",endDraw);
document.querySelectorAll(".tool[data-tool]").forEach(b=>b.addEventListener("click",()=>{activeTool=b.dataset.tool;document.querySelectorAll(".tool[data-tool]").forEach(x=>x.classList.toggle("active",x===b))}));
$("brushSize").addEventListener("input",e=>$("sizeValue").textContent=e.target.value);
$("undoBtn").addEventListener("click",()=>{if(!undoStack.length)return;redoStack.push(canvas.toDataURL());restore(undoStack.pop());updateUndoRedo()});$("redoBtn").addEventListener("click",()=>{if(!redoStack.length)return;undoStack.push(canvas.toDataURL());restore(redoStack.pop());updateUndoRedo()});$("clearBtn").addEventListener("click",()=>{snapshot();clearCanvas()});$("promptInput").addEventListener("keydown",e=>{if(e.key==="Enter")startRound()});
const localAIClient=Txt2ImgWorkerClient.createDefault();
let localAIReady=false,localAIBusy=false,activePalette=[];
function setGenStatus(message,pct){$("genProgress").classList.remove("hidden");$("genStatus").textContent=message;if(typeof pct==="number")$("genProgressBar").value=Math.max(0,Math.min(100,pct));else $("genProgressBar").removeAttribute("value")}
function palettePrompt(level){
 const specs={
 easy:"EASY DRAWING LEVEL: one large simple recognizable subject, bold clean silhouette, front-facing or side view, plain uncluttered background, only 3 to 5 large shapes, minimal details, broad flat colour regions, no tiny objects, no text.",
 normal:"NORMAL DRAWING LEVEL: one main subject with 2 or 3 clearly separated supporting objects, moderately simple background, 5 to 8 distinct shapes, visible outlines, moderate detail, avoid tiny texture.",
 hard:"HARD DRAWING LEVEL: a rich scene with 5 to 7 distinct objects, foreground middle-ground and background, overlapping forms, varied shapes, detailed but clearly separated components, richer textures.",
 expert:"EXPERT DRAWING LEVEL: intricate detailed scene with 8 to 12 distinct elements, layered composition, complex silhouettes, fine decorative details, rich lighting and textures, multiple depth planes."
 };
 return specs[level]||specs.easy;
}
function extractPaletteAndQuantize(img){
 const w=512,h=512,cv=document.createElement("canvas");cv.width=w;cv.height=h;
 const x=cv.getContext("2d",{willReadFrequently:true});x.fillStyle="#fff";x.fillRect(0,0,w,h);x.drawImage(img,0,0,w,h);
 const image=x.getImageData(0,0,w,h),d=image.data,bins=new Map();
 for(let i=0;i<d.length;i+=16){const r=d[i]>>4,g=d[i+1]>>4,b=d[i+2]>>4,key=(r<<8)|(g<<4)|b;let q=bins.get(key);if(!q)bins.set(key,q={r:0,g:0,b:0,n:0});q.r+=d[i];q.g+=d[i+1];q.b+=d[i+2];q.n++}
 const ranked=[...bins.values()].sort((a,b)=>b.n-a.n).slice(0,12);
 let palette=ranked.map(q=>[Math.round(q.r/q.n),Math.round(q.g/q.n),Math.round(q.b/q.n)]);
 if(!palette.length)palette=[[255,255,255]];
 for(let i=0;i<d.length;i+=4){let best=palette[0],bd=Infinity;for(const p of palette){const dr=d[i]-p[0],dg=d[i+1]-p[1],db=d[i+2]-p[2],dist=dr*dr+dg*dg+db*db;if(dist<bd){bd=dist;best=p}}d[i]=best[0];d[i+1]=best[1];d[i+2]=best[2]}
 x.putImageData(image,0,0);activePalette=palette;renderPalette();
 return new Promise(resolve=>cv.toBlob(blob=>resolve(blob),"image/png"));
}
function renderPalette(){
 const host=$("generatedPalette");if(!host)return;host.innerHTML="";
 activePalette.forEach(rgb=>{const hex="#"+rgb.map(v=>v.toString(16).padStart(2,"0")).join("");const btn=document.createElement("button");btn.type="button";btn.className="palette-swatch";btn.style.background=hex;btn.title=hex;btn.setAttribute("aria-label","Use colour "+hex);btn.addEventListener("click",()=>{$("brushColor").value=hex});host.appendChild(btn)});
}
async function generateLocalReference(prompt){
 if(localAIBusy)return false;
 localAIBusy=true;const btn=$("startBtn");btn.disabled=true;btn.textContent="GENERATING YOUR IMAGE…";$("genProgress").classList.remove("hidden");$("genProgressBar").value=0;
 try{
  if(!navigator.gpu)throw new Error("WebGPU is unavailable in this browser/device.");
  setGenStatus("Checking browser graphics support…",1);
  const caps=await localAIClient.detect();if(!caps.webgpu)throw new Error("WebGPU is not supported by this browser graphics setup.");
  if(!localAIReady){setGenStatus("Downloading free SD-Turbo model and tokenizer…",2);const loaded=await localAIClient.load("sd-turbo",{backendPreference:["webgpu"]},p=>setGenStatus(p.message||"Downloading AI model…",p.pct));if(!loaded?.ok)throw new Error(loaded?.message||"The SD-Turbo model failed to load.");localAIReady=true}
  const levelPrompt=palettePrompt(difficulty);
  const fullPrompt=prompt+". "+levelPrompt+" Clear composition, strong readable silhouettes, illustration, no lettering, no watermark.";
  setGenStatus("Generating a "+difficulty+"-level reference image on this computer…",8);
  const {promise}=localAIClient.generate({prompt:fullPrompt,seed:Math.floor(Math.random()*2147483647)},e=>setGenStatus("Generating image · "+(e.phase||"working"),e.pct),{busyPolicy:"queue",debounceMs:100});
  const result=await promise;if(!result?.ok)throw new Error(result?.message||"Image generation failed.");
  setGenStatus("Building the 12-colour drawing palette…",92);
  const img=new Image(),sourceUrl=URL.createObjectURL(result.blob);
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error("Generated image could not be decoded."));img.src=sourceUrl});
  const quantized=await extractPaletteAndQuantize(img);URL.revokeObjectURL(sourceUrl);
  const finalUrl=URL.createObjectURL(quantized);
  await new Promise((resolve,reject)=>{const check=new Image();check.onload=()=>{referenceImage=check;referenceUrl=finalUrl;referenceStage.innerHTML="";check.alt="SketchRush AI generated reference image";referenceStage.appendChild(check);$("downloadReference").disabled=false;$("beginDrawingBtn").disabled=false;resolve()};check.onerror=reject;check.src=finalUrl});
  setGenStatus("Ready! Every reference-image pixel now uses one of the 12 palette colours.",100);return true;
 }catch(err){console.error("SketchRush AI generation error:",err);setGenStatus("Generation failed",0);showError(err?.message||"The local AI generator could not run.");return false}
 finally{localAIBusy=false;btn.disabled=false;btn.textContent="CREATE CHALLENGE"}
}
clearCanvas();updateUndoRedo();updateTimer();
})();