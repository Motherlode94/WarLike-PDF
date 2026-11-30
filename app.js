import {PDFDocument,StandardFonts,rgb,degrees} from 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm';
import {LIMITS,PAGE_SIZES,movePages,nudge,select,parseRanges,pageLabel,labelPosition,validateNote,parseHex,createHistory,exportName,unsupportedChars,parity,invert,reverseOrder,chunks,interleave,sourceStats,previewScale} from './core.mjs';

const $=s=>document.querySelector(s);
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);for(const k of kids)n.append(k);return n};
// sources[i] = {name, bytes, doc, preview?} · images[id] = {bytes, type, url, ratio}
let sources=[],images={},pages=[],sel=[],anchor=-1,loading=false,previewToken=0,rendering=null,dragFrom=null,editingNote=-1;
const frDate=()=>new Date().toLocaleDateString('fr-FR');
const history=createHistory(60);
const message=t=>{$('#status').textContent=t};
const current=()=>pages[sel.at(-1)]||null;
const curIndex=()=>sel.length?sel.at(-1):-1;
const snapshot=()=>({pages,sel});
function commit(){history.push(snapshot())}

// ---------- Rendu PDF.js (aperçu et miniatures) ----------
let pdfjsInit=null;
function getPDFJS(){if(pdfjsInit)return pdfjsInit;pdfjsInit=import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs').then(m=>{m.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';return m}).catch(e=>{pdfjsInit=null;throw e});return pdfjsInit}
async function pdfPage(item){const lib=await getPDFJS(),src=sources[item.source];if(!src.preview)src.preview=lib.getDocument({data:src.bytes.slice(),disableJavaScript:true}).promise;return (await src.preview).getPage(item.page+1)}
const thumbCache=new Map();
async function thumbnail(item){if(item.source<0)return null;const key=item.source+':'+item.page+':'+item.rotation;if(thumbCache.has(key))return thumbCache.get(key);
 const job=(async()=>{const page=await pdfPage(item),vp0=page.getViewport({scale:1,rotation:(page.rotate+item.rotation)%360}),vp=page.getViewport({scale:150/Math.max(vp0.width,vp0.height),rotation:(page.rotate+item.rotation)%360});
  const c=el('canvas',{width:Math.ceil(vp.width),height:Math.ceil(vp.height)});await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;return c.toDataURL('image/png')})().catch(()=>null);
 thumbCache.set(key,job);return job}
const io='IntersectionObserver' in window?new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){io.unobserve(e.target);e.target._load?.()}},{rootMargin:'200px'}):null;

// ---------- Liste des pages ----------
function refresh(){const list=$('#pageList');list.replaceChildren();$('#count').textContent=String(pages.length);
 sel=sel.filter(i=>i>=0&&i<pages.length);
 pages.forEach((p,i)=>{const src=sources[p.source],on=sel.includes(i);
  const img=el('img',{alt:'',className:'thumb'});const ph=el('span',{className:'thumbPh',textContent:p.source<0?'Page blanche':''});
  const fig=el('span',{className:'thumbBox'+(p.rotation%180?' turned':'')},img,ph);
  const btn=el('button',{type:'button',className:'pageBtn'+(on?' selected':''),draggable:true,role:'option',ariaSelected:String(on),title:(src?src.name+' · page '+(p.page+1):'Page blanche')},
   fig,el('span',{className:'pageNumber',textContent:String(i+1)}),el('small',{className:'pageMeta',textContent:(src?src.name.replace(/\.pdf$/i,'')+' · p.'+(p.page+1):'Blanche')+(p.rotation?' · '+p.rotation+'°':'')+(p.notes.length+(p.images?.length||0)?' · ✎'+(p.notes.length+(p.images?.length||0)):'')}));
  img.hidden=true;btn._load=async()=>{const url=await thumbnail(p);if(url){img.src=url;img.hidden=false;ph.hidden=true}else if(p.source>=0)ph.textContent='Page '+(p.page+1)};
  if(io)io.observe(btn);else btn._load();
  btn.onclick=e=>{const r=select(sel,anchor,i,{ctrl:e.ctrlKey||e.metaKey,shift:e.shiftKey});sel=r.selection;anchor=r.anchor;refresh()};
  btn.ondragstart=e=>{if(!sel.includes(i)){sel=[i];anchor=i}dragFrom=[...sel];e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','pages');btn.classList.add('dragging')};
  btn.ondragend=()=>{dragFrom=null;document.querySelectorAll('.dropBefore,.dropAfter').forEach(x=>x.classList.remove('dropBefore','dropAfter'))};
  btn.ondragover=e=>{if(!dragFrom)return;e.preventDefault();const after=e.offsetY>btn.offsetHeight/2;btn.classList.toggle('dropAfter',after);btn.classList.toggle('dropBefore',!after)};
  btn.ondragleave=()=>btn.classList.remove('dropBefore','dropAfter');
  btn.ondrop=e=>{if(!dragFrom)return;e.preventDefault();e.stopPropagation();const to=i+(e.offsetY>btn.offsetHeight/2?1:0);commit();const r=movePages(pages,dragFrom,to);pages=r.list;sel=r.selection;anchor=sel.at(-1)??-1;dragFrom=null;refresh();message('Pages déplacées.')};
  list.append(btn)});
 const has=sel.length>0,one=curIndex();
 $('#selInfo').textContent=sel.length>1?'· '+sel.length+' sélectionnées':'';
 $('#pageTitle').textContent=has?'Page '+(one+1)+' / '+pages.length:'Prévisualisation';
 for(const id of ['rotateLeft','rotateRight','duplicate','remove','addText','addImage'])$('#'+id).disabled=!has||loading;
 $('#moveUp').disabled=!has||Math.min(...sel)===0||loading;$('#moveDown').disabled=!has||Math.max(...sel)===pages.length-1||loading;
 $('#export').disabled=!pages.length||loading;$('#clear').disabled=!pages.length||loading;$('#selectAll').disabled=!pages.length;$('#blank').disabled=loading||pages.length>=LIMITS.pages;
 $('#undo').disabled=!history.canUndo||loading;$('#redo').disabled=!history.canRedo||loading;
 for(const id of ['selOdd','selEven','selInvert','reverse'])$('#'+id).disabled=!pages.length||loading;
 $('#addTextAll').disabled=sel.length<2||loading;
 $('#empty').hidden=has;$('#previewCanvas').hidden=!has;
 renderItems();renderSources();renderPreview()}

function stopEditing(){editingNote=-1;$('#addText').textContent='Ajouter le texte'}
function renderItems(){const item=current(),notes=$('#annotations'),imgs=$('#images');notes.replaceChildren();imgs.replaceChildren();if(!item||editingNote>=item.notes.length)stopEditing();if(!item)return;
 item.notes.forEach((note,i)=>notes.append(el('div',{className:'annotationRow'+(i===editingNote?' editing':'')},el('span',{textContent:note.text}),
  el('button',{type:'button',textContent:'Modifier',onclick:()=>{editingNote=i;$('#text').value=note.text;$('#textX').value=note.x;$('#textY').value=note.y;$('#textSize').value=note.size;$('#textColor').value=note.color;$('#addText').textContent='Enregistrer le texte';renderItems();$('#text').focus();message('Modifie le texte puis enregistre.')}}),
  el('button',{type:'button',textContent:'Retirer',onclick:()=>{commit();item.notes.splice(i,1);stopEditing();refresh()}}))));
 (item.images||[]).forEach((im,i)=>imgs.append(el('div',{className:'annotationRow'},el('span',{textContent:'Image · '+im.w+' % de large'}),el('button',{type:'button',textContent:'Retirer',onclick:()=>{commit();item.images.splice(i,1);refresh()}}))))}

// ---------- Import ----------
async function importFiles(files){
 if(loading)return;const incoming=[...files].filter(f=>/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name));if(!incoming.length)return message('Aucun PDF dans la sélection.');
 if(sources.length+incoming.length>LIMITS.files)return message('Maximum '+LIMITS.files+' fichiers par projet.');
 loading=true;$('#files').disabled=true;message('Vérification des fichiers…');
 try{const pendingSources=[],pendingPages=[];
  for(const file of incoming){if(file.size>LIMITS.bytes)throw Error('Fichier trop volumineux : '+file.name);if(!file.size)throw Error('Fichier vide : '+file.name);
   const bytes=new Uint8Array(await file.arrayBuffer());const doc=await PDFDocument.load(bytes,{ignoreEncryption:false,updateMetadata:false});const count=doc.getPageCount();
   if(count===0)throw Error('PDF sans pages : '+file.name);if(pages.length+pendingPages.length+count>LIMITS.pages)throw Error('Limite de '+LIMITS.pages+' pages dépassée.');
   const sourceIndex=sources.length+pendingSources.length;pendingSources.push({name:file.name,bytes,doc});
   for(let p=0;p<count;p++)pendingPages.push({source:sourceIndex,page:p,rotation:0,notes:[],images:[]});
   if(!$('#docTitle').value&&sources.length+pendingSources.length===1){const t=doc.getTitle?.();$('#docTitle').value=t||file.name.replace(/\.pdf$/i,'')}}
  // Mise à jour atomique : soit tous les fichiers validés sont ajoutés, soit aucun.
  commit();sources.push(...pendingSources);pages.push(...pendingPages);if(!sel.length&&pages.length){sel=[0];anchor=0}
  message(pages.length+' pages dans le projet.')}
 catch(error){message('Import annulé sans modification : '+(error.message||error))}
 finally{loading=false;$('#files').disabled=false;$('#files').value='';refresh()}}
$('#files').onchange=e=>importFiles(e.target.files||[]);

// Glisser-déposer de fichiers sur la fenêtre
let dragDepth=0;
addEventListener('dragenter',e=>{if(e.dataTransfer?.types?.includes('Files')){dragDepth++;$('#dropHint').hidden=false}});
addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;$('#dropHint').hidden=true}});
addEventListener('dragover',e=>{if(e.dataTransfer?.types?.includes('Files'))e.preventDefault()});
addEventListener('drop',e=>{if(!e.dataTransfer?.files?.length)return;e.preventDefault();dragDepth=0;$('#dropHint').hidden=true;const fs=[...e.dataTransfer.files];
 const pdfs=fs.filter(f=>/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name)),img=fs.find(f=>/^image\/(png|jpeg)$/.test(f.type));if(pdfs.length)importFiles(pdfs);else if(img)addImageFile(img)});

// ---------- Opérations sur la sélection ----------
function move(delta){if(!sel.length)return;commit();const r=nudge(pages,sel,delta);pages=r.list;sel=r.selection;anchor=sel.at(-1);refresh()}
$('#moveUp').onclick=()=>move(-1);$('#moveDown').onclick=()=>move(1);
function rotate(angle){if(!sel.length)return;commit();for(const i of sel)pages[i].rotation=(pages[i].rotation+angle+360)%360;refresh()}
$('#rotateLeft').onclick=()=>rotate(-90);$('#rotateRight').onclick=()=>rotate(90);
$('#duplicate').onclick=()=>{if(!sel.length)return;if(pages.length+sel.length>LIMITS.pages)return message('Limite de pages atteinte.');commit();const s=[...sel].sort((a,b)=>a-b),copies=s.map(i=>structuredClone(pages[i])),at=s.at(-1)+1;pages.splice(at,0,...copies);sel=copies.map((_,k)=>at+k);anchor=sel.at(-1);refresh();message(copies.length+' page(s) dupliquée(s).')};
$('#remove').onclick=()=>{if(!sel.length)return;commit();const n=sel.length,first=Math.min(...sel);pages=pages.filter((_,i)=>!sel.includes(i));sel=pages.length?[Math.min(first,pages.length-1)]:[];anchor=sel[0]??-1;refresh();message(n+' page(s) supprimée(s). Ctrl+Z pour annuler.')};
$('#blank').onclick=()=>{commit();const at=sel.length?Math.max(...sel)+1:pages.length,ref=current();let size=PAGE_SIZES.A4;if(ref&&ref.source>=0){const s=sources[ref.source].doc.getPage(ref.page).getSize();size=[s.width,s.height]}else if(ref?.size)size=ref.size;
 pages.splice(at,0,{source:-1,page:0,size,rotation:0,notes:[],images:[]});sel=[at];anchor=at;refresh();message('Page blanche ajoutée.')};
$('#selectAll').onclick=()=>{sel=pages.map((_,i)=>i);anchor=0;refresh()};
$('#clear').onclick=()=>{if(!confirm('Vider toutes les pages du projet ?'))return;commit();pages=[];sel=[];anchor=-1;refresh();message('Projet vidé. Ctrl+Z pour annuler.')};
// Fichiers sources : pages restantes de chaque fichier, sélection ou retrait en bloc, intercalage recto / verso.
function renderSources(){const box=$('#sources'),stats=sourceStats(pages,sources.length),live=stats.map((n,i)=>n?i:-1).filter(i=>i>=0);
 box.replaceChildren(...live.map(i=>el('div',{className:'annotationRow'},el('span',{textContent:sources[i].name+' · '+stats[i]+' page'+(stats[i]>1?'s':'')+' sur '+sources[i].doc.getPageCount()+' · '+Math.max(1,Math.round(sources[i].bytes.byteLength/1024))+' Ko'}),
  el('button',{type:'button',textContent:'Sélectionner',onclick:()=>{sel=pages.map((p,k)=>p.source===i?k:-1).filter(k=>k>=0);anchor=sel.at(-1)??-1;refresh()}}),
  el('button',{type:'button',textContent:'Retirer',onclick:()=>{commit();const n=stats[i];pages=pages.filter(p=>p.source!==i);sel=pages.length?[0]:[];anchor=sel[0]??-1;refresh();message(n+' page(s) de « '+sources[i].name+' » retirée(s). Ctrl+Z pour annuler.')}}))));
 $('#noSources').hidden=live.length>0;$('#interleaveWrap').hidden=live.length!==2;
 if(live.length===2)$('#interleaveHint').textContent='Alterne les pages de « '+sources[live[0]].name+' » (rectos) et de « '+sources[live[1]].name+' » (versos).';
 $('#interleave').dataset.a=live[0]??'';$('#interleave').dataset.b=live[1]??''}
$('#interleave').onclick=e=>{const a=Number(e.currentTarget.dataset.a),b=Number(e.currentTarget.dataset.b),of=s=>pages.map((p,k)=>p.source===s?k:-1).filter(k=>k>=0),A=of(a),B=of(b);if(!A.length||!B.length)return;
 commit();const r=interleave(pages,A,B,$('#interleaveReverse').checked);pages=r.list;sel=r.selection;anchor=sel.at(-1)??-1;refresh();message('Pages intercalées : '+A.length+' rectos et '+B.length+' versos.'+(A.length!==B.length?' Les deux fichiers n’ont pas le même nombre de pages : vérifie l’ordre.':''))};
$('#selOdd').onclick=()=>{sel=parity(pages.length,true);anchor=sel.at(-1)??-1;refresh()};
$('#selEven').onclick=()=>{sel=parity(pages.length,false);anchor=sel.at(-1)??-1;refresh()};
$('#selInvert').onclick=()=>{sel=invert(sel,pages.length);anchor=sel.at(-1)??-1;refresh()};
$('#reverse').onclick=()=>{if(!pages.length)return;commit();const whole=sel.length<2,r=reverseOrder(pages,sel);pages=r.list;if(!whole)sel=r.selection;refresh();message(whole?'Ordre de tout le document inversé.':'Ordre des '+sel.length+' pages sélectionnées inversé.')};
$('#zoom').onchange=()=>{$('#previewCanvas').classList.toggle('zoomed',$('#zoom').value!=='fit');renderPreview()};
function undo(){const s=history.undo(snapshot());if(!s)return;pages=s.pages;sel=s.sel;anchor=sel.at(-1)??-1;refresh();message('Action annulée.')}
function redo(){const s=history.redo(snapshot());if(!s)return;pages=s.pages;sel=s.sel;anchor=sel.at(-1)??-1;refresh();message('Action rétablie.')}
$('#undo').onclick=undo;$('#redo').onclick=redo;

// ---------- Texte et images ----------
$('#addText').onclick=()=>{const item=current();if(!item)return;const note={text:$('#text').value.trim(),x:+$('#textX').value,y:+$('#textY').value,size:+$('#textSize').value,color:$('#textColor').value};
 const err=validateNote(note);if(err)return message(err);if(item.notes.length>=LIMITS.notes)return message('Maximum '+LIMITS.notes+' textes par page.');
 const bad=unsupportedChars(note.text);commit();if(editingNote>=0&&item.notes[editingNote]){item.notes[editingNote]=note;stopEditing();$('#text').value='';refresh();return message('Texte modifié.'+(bad.length?' Caractères non pris en charge par la police (remplacés par « ? ») : '+bad.join(' '):''))}item.notes.push(note);$('#text').value='';refresh();message('Texte ajouté à la page '+(curIndex()+1)+'.'+(bad.length?' Caractères non pris en charge par la police (remplacés par « ? ») : '+bad.join(' '):''))};
$('#addTextAll').onclick=()=>{if(sel.length<2)return;const note={text:$('#text').value.trim(),x:+$('#textX').value,y:+$('#textY').value,size:+$('#textSize').value,color:$('#textColor').value},err=validateNote(note);if(err)return message(err);
 const targets=sel.filter(i=>pages[i].notes.length<LIMITS.notes);if(!targets.length)return message('Maximum '+LIMITS.notes+' textes par page.');
 commit();for(const i of targets)pages[i].notes.push({...note});stopEditing();$('#text').value='';refresh();message('Texte ajouté à '+targets.length+' page(s).'+(targets.length<sel.length?' '+(sel.length-targets.length)+' page(s) déjà pleine(s) ignorée(s).':''))};
$('#text').addEventListener('keydown',e=>{if(e.key==='Enter')$('#addText').click()});
let pendingImage=null;
async function addImageFile(file){if(!current())return message('Sélectionne d’abord une page.');if(file.size>8*1024*1024)return message('Image trop lourde (8 Mo maximum).');
 const bytes=new Uint8Array(await file.arrayBuffer()),type=file.type==='image/png'?'png':'jpg';let ratio=1;
 try{const bmp=await createImageBitmap(new Blob([bytes],{type:file.type}));ratio=bmp.height/bmp.width}catch{return message('Image illisible.')}
 const id='img'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);images[id]={bytes,type,ratio,url:URL.createObjectURL(new Blob([bytes],{type:file.type}))};pendingImage=id;placeImage()}
function placeImage(){const item=current();if(!item||!pendingImage)return;const x=+$('#imgX').value,y=+$('#imgY').value,w=+$('#imgW').value;
 if(![x,y,w].every(Number.isFinite)||x<0||x>100||y<0||y>100||w<2||w>100)return message('Position ou largeur incorrecte.');if((item.images||[]).length>=LIMITS.images)return message('Maximum '+LIMITS.images+' images par page.');
 commit();(item.images??=[]).push({id:pendingImage,x,y,w});refresh();message('Image placée sur la page '+(curIndex()+1)+'.')}
$('#imageFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)addImageFile(f)};
$('#addImage').onclick=()=>{if(!pendingImage)return message('Choisis d’abord une image PNG ou JPG.');placeImage()};
// Clic sur l'aperçu : place les coordonnées des formulaires texte et image
$('#previewCanvas').addEventListener('click',e=>{const c=e.currentTarget,r=c.getBoundingClientRect(),x=Math.round((e.clientX-r.left)/r.width*100),y=Math.round((e.clientY-r.top)/r.height*100);
 $('#textX').value=$('#imgX').value=x;$('#textY').value=$('#imgY').value=y;message('Position choisie : '+x+' % / '+y+' %. Ajoute un texte ou une image.')});

// ---------- Aperçu ----------
function drawOverlays(ctx,item,w,h,scale,index,total){
 for(const im of item.images||[]){const meta=images[im.id];if(!meta)continue;const iw=im.w/100*w,ih=iw*meta.ratio;const tag=new Image();tag.src=meta.url;const draw=()=>ctx.drawImage(tag,im.x/100*w,im.y/100*h-ih,iw,ih);if(tag.complete)draw();else tag.onload=draw}
 for(const note of item.notes){ctx.save();ctx.fillStyle=note.color;ctx.font=Math.round(note.size*scale)+'px Helvetica, Arial, sans-serif';note.text.split(/\r?\n/).forEach((l,k)=>ctx.fillText(l,note.x/100*w,note.y/100*h+k*note.size*1.3*scale));ctx.restore()}
 const o=options();if(o.wm){ctx.save();ctx.globalAlpha=o.wmOpacity;ctx.fillStyle=o.wmColor;ctx.font='bold '+Math.round(Math.min(w,h)/8)+'px Helvetica, Arial, sans-serif';ctx.translate(w/2,h/2);ctx.rotate(-Math.atan2(h,w));ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(o.wmText,0,0);ctx.restore()}
 if(o.numbers){const label=pageLabel(o.numFormat,index+1,total,{date:frDate(),title:o.title});ctx.save();ctx.fillStyle='#333';ctx.font=Math.round(o.numSize*scale)+'px Helvetica, Arial, sans-serif';const tw=ctx.measureText(label).width;const p=labelPosition(o.numPos,w,h,tw,o.numSize*scale,28*scale);ctx.fillText(label,p.x,h-p.y);ctx.restore()}}
// `keepStatus` : le prochain aperçu ne remplace pas le message affiché (résultat d'un export, par exemple).
let keepStatus=false;
async function renderPreview(){const quiet=keepStatus,say=t=>{if(!quiet)message(t)};keepStatus=false;const token=++previewToken,item=current(),canvas=$('#previewCanvas');if(!item){canvas.width=1;canvas.height=1;return}
 const index=curIndex(),total=pages.length,ctx=canvas.getContext('2d');
 try{if(item.source<0){const [pw,ph]=item.rotation%180?[...item.size].reverse():item.size,scale=previewScale($('#zoom').value,pw,ph);canvas.width=Math.ceil(pw*scale);canvas.height=Math.ceil(ph*scale);ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);drawOverlays(ctx,item,canvas.width,canvas.height,scale,index,total);say('Page blanche.');return}
  say('Prévisualisation…');const page=await pdfPage(item);if(token!==previewToken)return;
  const angle=(page.rotate+item.rotation)%360,vp0=page.getViewport({scale:1,rotation:angle}),scale=previewScale($('#zoom').value,vp0.width,vp0.height),vp=page.getViewport({scale,rotation:angle});
  canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);if(rendering){try{rendering.cancel()}catch{}rendering=null}
  rendering=page.render({canvasContext:ctx,viewport:vp});await rendering.promise;rendering=null;if(token!==previewToken)return;
  drawOverlays(ctx,item,canvas.width,canvas.height,scale,index,total);say('Prévisualisation locale.')}
 catch(error){if(token!==previewToken||/cancel/i.test(error?.name||''))return;message('Prévisualisation indisponible : '+(error.message||error)+'. L’export reste disponible.');canvas.hidden=true;$('#empty').hidden=false;$('#empty').textContent='Aperçu indisponible. La manipulation des pages reste accessible.'}}

// ---------- Options d'export ----------
function options(){return {numbers:$('#numbers').checked,numFormat:$('#numFormat').value||'{n}',numPos:$('#numPos').value,numSize:Math.max(6,Math.min(24,+$('#numSize').value||10)),
 wm:$('#wmOn').checked&&!!$('#wmText').value.trim(),wmText:$('#wmText').value.trim(),wmOpacity:Math.max(.05,Math.min(.6,(+$('#wmOpacity').value||15)/100)),wmColor:$('#wmColor').value,
 title:$('#docTitle').value.trim(),author:$('#docAuthor').value.trim(),range:$('#range').value,custom:$('#customRange').value,split:Math.max(0,Math.min(300,Math.floor(+$('#splitSize').value||0)))}}
for(const id of ['numbers','numFormat','numPos','numSize','wmOn','wmText','wmOpacity','wmColor','docTitle'])$('#'+id).addEventListener('input',()=>renderPreview());
$('#range').onchange=()=>{$('#customWrap').hidden=$('#range').value!=='custom'};
const safe=t=>{const bad=unsupportedChars(t);return bad.length?[...t].map(c=>bad.includes(c)?'?':c).join(''):t};

// ---------- Export ----------
// Construit un PDF à partir d'une liste d'indices de pages.
async function buildPdf(indices,o){const output=await PDFDocument.create(),font=await output.embedFont(StandardFonts.Helvetica),bold=await output.embedFont(StandardFonts.HelveticaBold),embedded={};
  for(const [k,idx] of indices.entries()){const item=pages[idx];let pg;
   if(item.source<0)pg=output.addPage(item.size);else{pg=(await output.copyPages(sources[item.source].doc,[item.page]))[0];output.addPage(pg)}
   const {width,height}=pg.getSize(),rot=((pg.getRotation().angle+item.rotation)%360+360)%360;
   // Les positions sont données sur la page telle qu'elle s'affiche : on les reporte dans le repère non tourné.
   const toPage=(fx,fy)=>{const vx=fx,vy=fy;switch(rot){case 90:return {x:vy*width,y:vx*height};case 180:return {x:(1-vx)*width,y:vy*height};case 270:return {x:(1-vy)*width,y:(1-vx)*height};default:return {x:vx*width,y:(1-vy)*height}}};
   const vw=rot%180?height:width;
   for(const im of item.images||[]){const meta=images[im.id];if(!meta)continue;embedded[im.id]??=meta.type==='png'?await output.embedPng(meta.bytes):await output.embedJpg(meta.bytes);
    const w=im.w/100*vw,h=w*meta.ratio,p=toPage(im.x/100,im.y/100);pg.drawImage(embedded[im.id],{x:p.x,y:p.y,width:w,height:h,rotate:degrees(rot)})}
   for(const note of item.notes){note.text.split(/\r?\n/).slice(0,12).forEach((line,l)=>{const p=toPage(note.x/100,note.y/100+l*note.size*1.3/(rot%180?width:height));pg.drawText(safe(line),{x:p.x,y:p.y,size:note.size,color:rgb(...parseHex(note.color)),font,rotate:degrees(rot)})})}
   pg.setRotation(degrees(rot));
   if(o.wm){const t=safe(o.wmText),vh=rot%180?width:height,size=Math.min(vw,vh)/8,tw=bold.widthOfTextAtSize(t,size),ang=Math.atan2(vh,vw),c=toPage(.5,.5);
    pg.drawText(t,{x:c.x-Math.cos(ang+rot*Math.PI/180)*tw/2,y:c.y-Math.sin(ang+rot*Math.PI/180)*tw/2,size,font:bold,color:rgb(...parseHex(o.wmColor)),opacity:o.wmOpacity,rotate:degrees(rot+ang*180/Math.PI)})}
   if(o.numbers){const label=safe(pageLabel(o.numFormat,k+1,indices.length,{date:frDate(),title:o.title})),tw=font.widthOfTextAtSize(label,o.numSize),vh=rot%180?width:height,pos=labelPosition(o.numPos,vw,vh,tw,o.numSize),p=toPage(pos.x/vw,1-pos.y/vh);
    pg.drawText(label,{x:p.x,y:p.y,size:o.numSize,font,color:rgb(.2,.2,.2),rotate:degrees(rot)})}}
  if(o.title)output.setTitle(o.title);if(o.author)output.setAuthor(o.author);output.setProducer('WarLike PDF');output.setCreator('WarLike PDF');
  return output.save()}
$('#export').onclick=async()=>{if(!pages.length||loading)return;const o=options();let indices;
 try{indices=o.range==='selection'?[...sel].sort((a,b)=>a-b):o.range==='custom'?parseRanges(o.custom,pages.length):pages.map((_,i)=>i)}catch(e){return message(e.message)}
 if(!indices.length)return message('Aucune page à exporter.');
 loading=true;refresh();message('Préparation du document…');
 try{const parts=o.split?chunks(indices,o.split):[indices];if(parts.length>20)throw Error('Cette découpe produirait '+parts.length+' fichiers (20 au maximum) : augmente le nombre de pages par fichier.');
  let size=0;for(const [n,part] of parts.entries()){const bytes=await buildPdf(part,o),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=el('a',{href:url,download:exportName(o.title,[o.range==='all'?'':'extrait',parts.length>1?'partie-'+(n+1):''].filter(Boolean).join('-'))});
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),6000);size+=bytes.byteLength;if(parts.length>1){message('Export… fichier '+(n+1)+' sur '+parts.length);await new Promise(r=>setTimeout(r,300))}}
  message(parts.length>1?parts.length+' PDF exportés : '+indices.length+' pages, '+Math.round(size/1024)+' Ko au total. Si le navigateur demande l’autorisation de télécharger plusieurs fichiers, accepte-la.':'PDF exporté : '+indices.length+' page(s), '+Math.round(size/1024)+' Ko.')}
 catch(error){message('Export impossible : '+(error.message||error))}finally{loading=false;keepStatus=true;refresh()}};

// ---------- Raccourcis clavier ----------
addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea'))return;const mod=e.ctrlKey||e.metaKey;
 if(mod&&e.key.toLowerCase()==='z'&&!e.shiftKey){e.preventDefault();undo()}else if(mod&&(e.key.toLowerCase()==='y'||(e.shiftKey&&e.key.toLowerCase()==='z'))){e.preventDefault();redo()}
 else if(mod&&e.key.toLowerCase()==='a'&&pages.length){e.preventDefault();$('#selectAll').click()}
 else if((e.key==='Delete'||e.key==='Backspace')&&sel.length){e.preventDefault();$('#remove').click()}
 else if(e.key.toLowerCase()==='r'&&sel.length&&!mod){rotate(e.shiftKey?-90:90)}
 else if((e.key==='ArrowDown'||e.key==='ArrowRight')&&pages.length){e.preventDefault();const i=Math.min(pages.length-1,curIndex()+1);if(e.altKey)move(1);else{sel=[i];anchor=i;refresh()}}
 else if((e.key==='ArrowUp'||e.key==='ArrowLeft')&&pages.length){e.preventDefault();const i=Math.max(0,curIndex()-1);if(e.altKey)move(-1);else{sel=[i];anchor=i;refresh()}}});
refresh();
