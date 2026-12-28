import { Txt2ImgWorkerClient } from "web-txt2img";
import { env } from "@xenova/transformers";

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
function features(source){const c=document.createElement("canvas");c.width=64;c.height=64;const x=c.getContext("2d",{willReadFrequently:true});x.fillStyle="#fff";x.fillRect(0,0,64,64);x.drawImage(source,0,0,64,64);const d=x.getImageData(0,0,64,64).data,lum=new Float32Array(4096),edges=new Float32Array(4096),hist=new Float32Array(12);for(let i=0;i<4096;i++){const k=i*4;lum[i]=(d[k]*.299+d[k+1]*.587+d[k+2]*.114)/255;const max=Math.max(d[k],d[k+1],d[k+2]),min=Math.min(d[k],d[k+1],d[k+2]);const angle=Math.atan2(Math.sqrt(3)*(d[k+1]-d[k+2]),2*d[k]-d[k+1]-d[k+2]);hist[Math.floor((angle+Math.PI)/(2*Math.PI)*6)%6]++;hist[max-min>45?6:9]++}for(let y=1;y<63;y++)for(let xx=1;xx<63;xx++){const i=y*64+xx,gx=lum[i+1]-lum[i-1],gy=lum[i+64]-lum[i-64];edges[i]=Math.min(1,Math.sqrt(gx*gx+gy*gy)*2.4)}const total=hist.reduce((a,b)=>a+b,0)||1;for(let i=0;i<hist.length;i++)hist[i]/=total;return{lum,edges,hist}}
function scoreFeatures(a,b){const cmp=(x,y)=>{let d=0;for(let i=0;i<x.length;i++)d+=Math.abs(x[i]-y[i]);return Math.max(0,1-d/x.length)};let hd=0;for(let i=0;i<a.hist.length;i++)hd+=Math.abs(a.hist[i]-b.hist[i]);return Math.round((cmp(a.lum,b.lum)*.48+cmp(a.edges,b.edges)*.37+Math.max(0,1-hd/2)*.15)*100)}
function finishRound(timeUp=false){if(timerId){clearInterval(timerId);timerId=null}drawing=false;roundStarted=false;if(!referenceImage){$("challengePanel").classList.add("hidden");$("setupPanel").classList.remove("hidden");showError("Import your Perchance-generated reference image before submitting. Your round has been paused.");return}const drawingUrl=exportDrawing();let score=0;try{score=scoreFeatures(features(referenceImage),features(canvas))}catch(err){console.warn(err)}$("challengePanel").classList.add("hidden");$("resultsPanel").classList.remove("hidden");$("resultReference").src=referenceUrl;$("resultDrawing").src=drawingUrl;$("scoreValue").textContent=score+"%";$("scoreRing").style.borderColor=score>=50?"#75e5ae":"#ff799c";$("scoreValue").style.color=score>=50?"#75e5ae":"#ff799c";$("resultKicker").textContent=score>=50?"✦ CHALLENGE PASSED":"CHALLENGE COMPLETE";$("resultTitle").textContent=score>=50?"You did it!":"Keep practising!";$("resultDescription").textContent=(timeUp?"Time ran out. ":"")+(score>=50?"You reached the 50% target. Great work!":"You scored below 50% this time. Try again and focus on the overall shapes.");$("saveOriginal").onclick=()=>download(exportReference(),"sketchrush-reference."+selectedExt());$("saveDrawing").onclick=()=>download(exportDrawing(),"sketchrush-drawing."+selectedExt());$("resultsPanel").scrollIntoView({behavior:"smooth",block:"start"})}
$("randomPrompt").addEventListener("click",()=>{$("promptInput").value=ideas[Math.floor(Math.random()*ideas.length)];clearError()});
document.querySelectorAll(".difficulty").forEach(b=>b.addEventListener("click",()=>{difficulty=b.dataset.level;document.querySelectorAll(".difficulty").forEach(x=>x.classList.toggle("active",x===b))}));
$("startBtn").addEventListener("click",startRound);$("copyPrompt").addEventListener("click",async()=>{const b=$("copyPrompt");try{await navigator.clipboard.writeText($("promptInput").value.trim());b.textContent="✓ Prompt copied";setTimeout(()=>b.textContent="⧉ Copy prompt",1800)}catch(_){showError("Clipboard access was blocked. Select and copy your prompt manually.");}});$("openPerchance").addEventListener("click",()=>window.open("https://perchance.org/ai-text-to-image-generator","_blank","noopener,noreferrer"));
$("referenceUpload").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0];if(!f)return;if(!f.type.startsWith("image/")){showError("Please choose an image file.");return}const r=new FileReader();r.onload=()=>{setReference(r.result);clearError()};r.readAsDataURL(f)});
$("downloadReference").addEventListener("click",()=>{if(referenceImage)download(exportReference(),"sketchrush-reference."+selectedExt())});$("beginDrawingBtn").addEventListener("click",()=>{if(!referenceImage||roundStarted)return;roundStarted=true;$("beginDrawingBtn").disabled=true;$("beginDrawingBtn").textContent="DRAWING LIVE";$("submitBtn").disabled=false;$("endBtn").disabled=false;timerId=setInterval(()=>{remaining--;updateTimer();if(remaining<=0)finishRound(true)},1000)});$("endBtn").addEventListener("click",()=>finishRound(false));$("submitBtn").addEventListener("click",()=>finishRound(false));
$("againBtn").addEventListener("click",()=>{$("resultsPanel").classList.add("hidden");$("setupPanel").classList.remove("hidden");$("setupPanel").scrollIntoView({behavior:"smooth",block:"start"})});
canvas.addEventListener("pointerdown",startDraw);canvas.addEventListener("pointermove",moveDraw);canvas.addEventListener("pointerup",endDraw);canvas.addEventListener("pointercancel",endDraw);canvas.addEventListener("pointerleave",endDraw);
document.querySelectorAll(".tool[data-tool]").forEach(b=>b.addEventListener("click",()=>{activeTool=b.dataset.tool;document.querySelectorAll(".tool[data-tool]").forEach(x=>x.classList.toggle("active",x===b))}));
$("brushSize").addEventListener("input",e=>$("sizeValue").textContent=e.target.value);
$("undoBtn").addEventListener("click",()=>{if(!undoStack.length)return;redoStack.push(canvas.toDataURL());restore(undoStack.pop());updateUndoRedo()});$("redoBtn").addEventListener("click",()=>{if(!redoStack.length)return;undoStack.push(canvas.toDataURL());restore(redoStack.pop());updateUndoRedo()});$("clearBtn").addEventListener("click",()=>{snapshot();clearCanvas()});$("promptInput").addEventListener("keydown",e=>{if(e.key==="Enter")startRound()});
const localAIClient=Txt2ImgWorkerClient.createDefault();
let localAIReady=false,localAIBusy=false;
function setGenStatus(message,pct){$("genProgress").classList.remove("hidden");$("genStatus").textContent=message;if(typeof pct==="number")$("genProgressBar").value=Math.max(0,Math.min(100,pct));else $("genProgressBar").removeAttribute("value")}
async function generateLocalReference(prompt){
 if(localAIBusy)return false;
 localAIBusy=true;const btn=$("startBtn");btn.disabled=true;btn.textContent="GENERATING YOUR IMAGE…";$("genProgress").classList.remove("hidden");$("genProgressBar").value=0;
 try{
  if(!navigator.gpu)throw new Error("WebGPU is unavailable in this browser/device. This local AI generator requires WebGPU; no account or payment can enable missing hardware support.");
  setGenStatus("Checking browser graphics support…",1);
  const caps=await localAIClient.detect();
  if(!caps.webgpu)throw new Error("WebGPU is not supported by your current browser graphics setup.");
  if(!localAIReady){
   setGenStatus("Downloading free SD-Turbo model and tokenizer. First download can be several GB…",2);
   const loaded=await localAIClient.load("sd-turbo",{backendPreference:["webgpu"]},p=>setGenStatus(p.message||"Downloading AI model…",p.pct));
   if(!loaded?.ok)throw new Error(loaded?.message||"The SD-Turbo model failed to load.");
   localAIReady=true;
  }
  setGenStatus("Generating your reference image on this computer…",5);
  const {promise}=localAIClient.generate({prompt:"A polished, clear illustration of "+prompt+". Centered subject, full composition, distinct silhouette, coherent details, attractive colors, uncluttered background.",seed:Math.floor(Math.random()*2147483647)},e=>setGenStatus("Generating image · "+(e.phase||"working"),e.pct),{busyPolicy:"queue",debounceMs:100});
  const result=await promise;
  if(!result?.ok)throw new Error(result?.message||("Image generation failed: "+(result?.reason||"unknown error")));
  const url=URL.createObjectURL(result.blob);setReference(url);
  setGenStatus("Your AI reference is ready!",100);
  return true;
 }catch(err){console.error("SketchRush AI generation error:",err);setGenStatus("Generation failed",0);showError(err?.message||"The local AI generator could not run.");return false}
 finally{localAIBusy=false;btn.disabled=false;btn.textContent="CREATE CHALLENGE"}
}

clearCanvas();updateUndoRedo();updateTimer();
})();