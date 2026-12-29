import { Txt2ImgWorkerClient } from "web-txt2img";
import { env, pipeline } from "@huggingface/transformers";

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
// SketchRush AI comparison: DINOv3 patch features from Hugging Face.
// Unlike a single whole-image CLIP vector, patch features preserve where visual
// structures occur, which is important when comparing a drawing with a reference.
const HF_VISION_MODEL="onnx-community/dinov3-vits16-pretrain-lvd1689m-ONNX";
let visionExtractorPromise=null,visionDevice="wasm";
async function getVisionExtractor(){
 if(visionExtractorPromise)return visionExtractorPromise;
 visionExtractorPromise=(async()=>{
  const opts={dtype:"q4"};
  if(navigator.gpu){
   try{visionDevice="webgpu";return await pipeline("image-feature-extraction",HF_VISION_MODEL,{...opts,device:"webgpu"})}
   catch(err){console.warn("DINOv3 WebGPU unavailable; using WASM",err)}
  }
  visionDevice="wasm";
  return await pipeline("image-feature-extraction",HF_VISION_MODEL,{...opts,device:"wasm"});
 })();
 try{return await visionExtractorPromise}catch(err){visionExtractorPromise=null;throw err}
}
function makeComparisonImage(source,isDrawing){
 const size=224,out=document.createElement("canvas");out.width=size;out.height=size;
 const x=out.getContext("2d",{willReadFrequently:true});x.fillStyle="#fff";x.fillRect(0,0,size,size);
 const sw=source.naturalWidth||source.videoWidth||source.width,sh=source.naturalHeight||source.videoHeight||source.height;
 if(!sw||!sh)throw new Error("One of the images has no readable dimensions.");
 if(isDrawing){
  // The drawing canvas is landscape while the reference art is square.
  // Compare its central square so the two subjects use the same framing.
  const side=Math.min(sw,sh),sx=(sw-side)/2,sy=(sh-side)/2;
  x.drawImage(source,sx,sy,side,side,0,0,size,size);
 }else{
  const scale=Math.min(size/sw,size/sh),dw=sw*scale,dh=sh*scale;
  x.drawImage(source,(size-dw)/2,(size-dh)/2,dw,dh);
 }
 return out;
}
function canvasBlob(canvas){
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not prepare an image for AI analysis.")),"image/png"));
}
function patchForeground(canvas){
 const {data}=canvas.getContext("2d",{willReadFrequently:true}).getImageData(0,0,224,224);
 const result=new Float32Array(196);
 for(let py=0;py<14;py++)for(let px=0;px<14;px++){
  let ink=0,total=0;
  for(let y=py*16;y<(py+1)*16;y++)for(let x=px*16;x<(px+1)*16;x++){
   const k=(y*224+x)*4,r=data[k],g=data[k+1],b=data[k+2];
   const distance=Math.max(255-r,255-g,255-b);
   ink+=Math.max(0,Math.min(1,(distance-14)/100));total++;
  }
  result[py*14+px]=ink/total;
 }
 return result;
}
function cosineAt(a,ai,b,bi,dim){
 let dot=0,aa=0,bb=0,oa=ai*dim,ob=bi*dim;
 for(let k=0;k<dim;k++){const x=a[oa+k],y=b[ob+k];dot+=x*y;aa+=x*x;bb+=y*y}
 return dot/(Math.sqrt(aa*bb)||1);
}
function patchMatchScore(ref,dra,refInk,draInk){
 const dim=ref.dims[2],tokens=ref.dims[1],patchCount=196,offset=tokens-patchCount;
 if(!dim||offset<1||dra.dims[1]!==tokens||dra.dims[2]!==dim)throw new Error("Unexpected DINOv3 feature dimensions; the model output could not be compared safely.");
 const r=ref.data,d=dra.data;
 const direction=(left,right,leftInk,rightInk)=>{
  let weighted=0,weights=0,coverageDiff=0,coverageWeight=0;
  for(let y=0;y<14;y++)for(let x=0;x<14;x++){
   const i=y*14+x,weight=.12+Math.max(leftInk[i],rightInk[i])*2.2;
   const aligned=cosineAt(left,offset+i,right,offset+i,dim);
   let nearby=-1;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const xx=x+dx,yy=y+dy;if(xx<0||xx>=14||yy<0||yy>=14)continue;
    nearby=Math.max(nearby,cosineAt(left,offset+i,right,offset+yy*14+xx,dim));
   }
   // Keep exact spatial alignment dominant; a small neighbourhood tolerates
   // slightly misplaced hand-drawn shapes without rewarding arbitrary scribbles.
   const local=.78*aligned+.22*nearby;
   weighted+=local*weight;weights+=weight;
   coverageDiff+=Math.abs(leftInk[i]-rightInk[i]);coverageWeight++;
  }
  return{similarity:weighted/weights,coverage:1-coverageDiff/coverageWeight};
 };
 const forward=direction(r,d,refInk,draInk),backward=direction(d,r,draInk,refInk);
 const visual=(forward.similarity+backward.similarity)/2;
 const coverage=(forward.coverage+backward.coverage)/2;
 // DINO cosine values are not percentages. This is an explicitly labelled
 // estimate, combining spatial patch agreement with drawing-coverage agreement.
 const visual01=Math.max(0,Math.min(1,(visual-.20)/.62));
 const coverage01=Math.max(0,Math.min(1,coverage));
 const score=Math.round(100*(.82*visual01+.18*coverage01));
 return{score,visual,coverage,patches:patchCount};
}
async function compareImagesWithAI(){
 const status=$("microcopyStatus");
 if(status)status.textContent="Loading DINOv3 vision model from Hugging Face…";
 const extractor=await getVisionExtractor();
 if(status)status.textContent="Preparing both images for a spatial AI comparison…";
 const refCanvas=makeComparisonImage(referenceImage,false);
 const drawCanvas=makeComparisonImage(canvas,true);
 const [refBlob,drawBlob]=await Promise.all([canvasBlob(refCanvas),canvasBlob(drawCanvas)]);
 const refUrl=URL.createObjectURL(refBlob),drawUrl=URL.createObjectURL(drawBlob);
 try{
  if(status)status.textContent="DINOv3 is analysing 196 image regions in each picture…";
  const [refFeatures,drawFeatures]=await Promise.all([
   extractor(refUrl,{pool:false}),
   extractor(drawUrl,{pool:false})
  ]);
  const result=patchMatchScore(refFeatures,drawFeatures,patchForeground(refCanvas),patchForeground(drawCanvas));
  return{...result,device:visionDevice};
 }finally{URL.revokeObjectURL(refUrl);URL.revokeObjectURL(drawUrl)}
}
async function finishRound(timeUp=false){
 if(timerId){clearInterval(timerId);timerId=null}drawing=false;roundStarted=false;
 if(!referenceImage){$("challengePanel").classList.add("hidden");$("setupPanel").classList.remove("hidden");showError("Generate a challenge or import a reference image before submitting. Your round has been paused.");return}
 const drawingUrl=exportDrawing();
 $("challengePanel").classList.add("hidden");$("resultsPanel").classList.remove("hidden");
 $("resultReference").src=referenceUrl;$("resultDrawing").src=drawingUrl;
 $("scoreValue").textContent="…";$("scoreRing").style.borderColor="#a78bfa";$("scoreValue").style.color="#a78bfa";
 $("resultKicker").textContent="✦ AI COMPARISON";$("resultTitle").textContent="Analysing your drawing…";
 $("resultDescription").textContent="Hugging Face DINOv3 is comparing the two images region by region. The first comparison downloads the model.";
 $("microcopyStatus").textContent="Loading AI vision model…";
 $("saveOriginal").onclick=()=>download(exportReference(),"sketchrush-reference."+selectedExt());
 $("saveDrawing").onclick=()=>download(exportDrawing(),"sketchrush-drawing."+selectedExt());
 $("resultsPanel").scrollIntoView({behavior:"smooth",block:"start"});
 try{
  const result=await compareImagesWithAI(),score=result.score;
  $("scoreValue").textContent=score+"%";$("scoreRing").style.borderColor=score>=50?"#75e5ae":"#ff799c";$("scoreValue").style.color=score>=50?"#75e5ae":"#ff799c";
  $("resultKicker").textContent=score>=50?"✦ AI MATCH":"AI MATCH RESULT";
  $("resultTitle").textContent=score>=50?"Strong match!":"Keep practising!";
  $("resultDescription").textContent=(timeUp?"Time ran out. ":"")+(score>=50?"The AI found a strong visual match.":"The AI found a weaker visual match. Try matching the main shapes, their positions and the overall coverage.");
  $("microcopyStatus").textContent="Compared with Hugging Face DINOv3 patch features ("+result.device.toUpperCase()+"). This is an AI visual-match estimate, not a guaranteed measure of artistic skill.";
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