/* ================= SBFILE: read study guides from files =================
   Text formats are read in the browser. Word, PowerPoint and Excel files are zip archives of XML, unzipped here with the
   browser's own DecompressionStream (no library). PDFs use pdf.js from cdnjs, loaded only when a PDF is picked.
   Photos and scanned PDF pages go to Claude to be transcribed, when the page may send it images. */
(()=>{
const PDFJS="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
const MAX_BYTES=25*1024*1024, MAX_IMG=12;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ext=n=>(String(n).toLowerCase().match(/\.([a-z0-9]+)$/)||[])[1]||"";
const TEXT_EXT=["txt","md","markdown","csv","tsv","json","rtf","html","htm","tex","text"];
const IMG_EXT=["png","jpg","jpeg","webp","gif","bmp"];
const ACCEPT=".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.tsv,.rtf,.html,.htm,.tex,.json,.png,.jpg,.jpeg,.webp,.gif,.bmp,.heic,.doc,.ppt,.xls,.pages,.key,.numbers";
const fail=(msg)=>{ const e=new Error(msg); e.user=true; return e; };

/* ---------- zip (stored + deflate) ---------- */
async function inflateRaw(bytes){
  if(typeof DecompressionStream==="undefined") throw fail("This browser can't open Office files. Update it, or save the file as a PDF.");
  const ds=new DecompressionStream("deflate-raw");
  const out=new Response(new Blob([bytes]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}
async function unzip(buf,want){
  const u8=new Uint8Array(buf), dv=new DataView(buf); let eocd=-1;
  for(let i=u8.length-22;i>=Math.max(0,u8.length-66000);i--){ if(dv.getUint32(i,true)===0x06054b50){ eocd=i; break; } }
  if(eocd<0) throw fail("That file looks damaged or isn't really an Office file.");
  const n=dv.getUint16(eocd+10,true); let p=dv.getUint32(eocd+16,true); const files={}, dec=new TextDecoder();
  for(let k=0;k<n;k++){
    if(dv.getUint32(p,true)!==0x02014b50) break;
    const method=dv.getUint16(p+10,true), csize=dv.getUint32(p+20,true), nl=dv.getUint16(p+28,true), xl=dv.getUint16(p+30,true), cl=dv.getUint16(p+32,true), off=dv.getUint32(p+42,true);
    const name=dec.decode(u8.subarray(p+46,p+46+nl)); p+=46+nl+xl+cl;
    if(want&&!want(name)) continue;
    const lnl=dv.getUint16(off+26,true), lxl=dv.getUint16(off+28,true), start=off+30+lnl+lxl, data=u8.subarray(start,start+csize);
    files[name]=method===0?data:method===8?await inflateRaw(data):null;
  }
  return files;
}
const xmlOf=bytes=>new DOMParser().parseFromString(new TextDecoder().decode(bytes),"application/xml");
const kids=(el,name)=>[...el.children].filter(c=>c.localName===name);
const desc=(el,name)=>[...el.getElementsByTagName("*")].filter(c=>c.localName===name);

/* ---------- Word ---------- */
function docxPara(p){
  /* keep bold runs as **term**: bold is how most guides mark the words that matter */
  const segs=[];
  const isBold=r=>{ const pr=r&&kids(r,"rPr")[0]; const b=pr&&kids(pr,"b")[0]; if(!b) return false; const v=b.getAttribute("w:val"); return v!=="0"&&v!=="false"; };
  for(const el of p.getElementsByTagName("*")){
    const n=el.localName;
    if(n==="t"){ let r=el.parentNode; while(r&&r.localName!=="r"&&r!==p) r=r.parentNode; const b=isBold(r); const last=segs[segs.length-1];
      if(last&&last.b===b) last.t+=el.textContent; else segs.push({t:el.textContent,b}); }
    else if(n==="tab") segs.push({t:"\t",b:false}); else if(n==="br"||n==="cr") segs.push({t:"\n",b:false});
  }
  const plain=segs.map(x=>x.t).join("");
  const allBold=segs.filter(x=>x.t.trim()).every(x=>x.b);
  let s=allBold?plain:segs.map(x=>x.b&&x.t.trim()?x.t.replace(/^(\s*)(.*?)(\s*)$/,"$1**$2**$3"):x.t).join("").replace(/\*\*\*\*/g,"");
  s=s.replace(/[ \t]+$/,"").replace(/[ \t]{3,}/g,"   ");
  if(!s.trim()) return "";
  const st=desc(p,"pStyle")[0], sv=st?(st.getAttribute("w:val")||""):"";
  if(/^(heading|title|berschrift|titre)/i.test(sv)){ const lv=+(sv.match(/\d/)||[1])[0]; return "#".repeat(Math.min(3,lv||1))+" "+s.trim(); }
  if(allBold&&!desc(p,"numPr").length&&s.trim().length<=70&&!/[.,;]$/.test(s.trim())&&!/\t/.test(s)) return "## "+s.trim();
  if(desc(p,"numPr").length){ const il=desc(p,"ilvl")[0]; const d=il?+(il.getAttribute("w:val")||0):0; return "  ".repeat(d)+"- "+s.trim(); }
  return s;
}
function docxBlock(el,out){
  for(const c of el.children){
    if(c.localName==="p") { const t=docxPara(c); if(t) out.push(t); }
    else if(c.localName==="tbl"){
      for(const tr of kids(c,"tr")){ const cells=kids(tr,"tc").map(tc=>{ const o=[]; docxBlock(tc,o); return o.map(x=>x.replace(/^#+ /,"")).join(" / ").replace(/\s+/g," ").trim(); });
        if(cells.some(Boolean)) out.push("| "+cells.join(" | ")+" |"); }
      out.push("");
    }
    else if(c.localName==="sdt"||c.localName==="sdtContent"||c.localName==="customXml") docxBlock(c,out);
  }
}
async function readDocx(buf){
  const f=await unzip(buf,n=>/^word\/(document|footnotes|endnotes)\.xml$/.test(n));
  if(!f["word/document.xml"]) throw fail("Couldn't find the text inside that Word file.");
  const out=[]; const body=desc(xmlOf(f["word/document.xml"]),"body")[0]; if(body) docxBlock(body,out);
  for(const k of ["word/footnotes.xml","word/endnotes.xml"]) if(f[k]){ const x=xmlOf(f[k]); const notes=desc(x,"p").map(docxPara).filter(t=>t&&t.trim().length>2); if(notes.length) out.push("","Notes:",...notes); }
  return {text:out.join("\n").replace(/\n{3,}/g,"\n\n").trim()};
}

/* ---------- PowerPoint ---------- */
function slideText(x){
  const lines=[];
  for(const p of desc(x,"p")){ if(p.namespaceURI&&!/drawingml/.test(p.namespaceURI)) continue; const t=desc(p,"t").map(e=>e.textContent).join("").trim(); if(t) lines.push(t); }
  return lines;
}
async function readPptx(buf){
  const f=await unzip(buf,n=>/^ppt\/(slides\/slide\d+\.xml|slides\/_rels\/slide\d+\.xml\.rels|notesSlides\/notesSlide\d+\.xml)$/.test(n));
  const slides=Object.keys(f).filter(k=>/^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a,b)=>+a.match(/(\d+)\.xml/)[1]-+b.match(/(\d+)\.xml/)[1]);
  if(!slides.length) throw fail("Couldn't find any slides in that PowerPoint.");
  const out=[];
  slides.forEach((k,i)=>{
    const lines=slideText(xmlOf(f[k]));
    const rel=f[k.replace("slides/","slides/_rels/")+".rels"]; let notes=[];
    if(rel){ const m=new TextDecoder().decode(rel).match(/notesSlides\/(notesSlide\d+\.xml)/); if(m&&f["ppt/notesSlides/"+m[1]]) notes=slideText(xmlOf(f["ppt/notesSlides/"+m[1]])).filter(t=>!/^\d+$/.test(t)); }
    if(!lines.length&&!notes.length) return;
    out.push(`## Slide ${i+1}${lines[0]?": "+lines[0]:""}`, ...lines.slice(1).map(l=>"- "+l));
    if(notes.length) out.push("Speaker notes: "+notes.join(" "));
    out.push("");
  });
  return {text:out.join("\n").trim(),pages:slides.length};
}

/* ---------- Excel ---------- */
async function readXlsx(buf){
  const f=await unzip(buf,n=>/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(n));
  const ss=f["xl/sharedStrings.xml"]?desc(xmlOf(f["xl/sharedStrings.xml"]),"si").map(si=>desc(si,"t").map(t=>t.textContent).join("")):[];
  const sheets=Object.keys(f).filter(k=>/worksheets\/sheet\d+\.xml$/.test(k)).sort((a,b)=>+a.match(/(\d+)\.xml/)[1]-+b.match(/(\d+)\.xml/)[1]);
  const out=[];
  sheets.forEach((k,i)=>{ const rows=desc(xmlOf(f[k]),"row").map(r=>kids(r,"c").map(c=>{ const t=c.getAttribute("t"), v=kids(c,"v")[0]; if(t==="s") return ss[+(v&&v.textContent)]||""; if(t==="inlineStr") return desc(c,"t").map(x=>x.textContent).join(""); return v?v.textContent:""; }).join(" | ")).filter(r=>r.replace(/[| ]/g,""));
    if(rows.length) out.push(`## Sheet ${i+1}`,...rows,""); });
  return {text:out.join("\n").trim(),pages:sheets.length};
}

/* ---------- PDF ---------- */
let pdfReady=null;
function loadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src; s.onload=res; s.onerror=()=>rej(fail("Couldn't load the PDF reader. Check your connection and try again.")); document.head.appendChild(s); }); }
function pdfLib(){
  if(!pdfReady) pdfReady=(async()=>{
    await loadScript(PDFJS+"pdf.min.js");
    await loadScript(PDFJS+"pdf.worker.min.js"); /* runs the worker code on the page itself: the sandboxed frame can't start a worker from a CDN */
    const L=window.pdfjsLib; if(!L) throw fail("Couldn't load the PDF reader.");
    L.GlobalWorkerOptions.workerSrc=PDFJS+"pdf.worker.min.js";
    return L;
  })().catch(e=>{ pdfReady=null; throw e; });
  return pdfReady;
}
function pageLines(items){
  const rows=[]; let cur=null;
  for(const it of items){
    if(!("str" in it)) continue;
    const y=it.transform[5], x=it.transform[4], h=Math.abs(it.height||it.transform[3]||10);
    if(!cur||Math.abs(cur.y-y)>h*0.55){ cur={y,parts:[]}; rows.push(cur); }
    cur.parts.push({x,s:it.str,w:it.width||0});
    if(it.hasEOL) cur=null;
  }
  return rows.map(r=>{ r.parts.sort((a,b)=>a.x-b.x); let s="", end=null;
    for(const p of r.parts){ if(end!==null&&p.x-end>2&&!/\s$/.test(s)&&!/^\s/.test(p.s)) s+=(p.x-end>18?"   ":" "); s+=p.s; end=p.x+p.w; }
    return s.replace(/\s+$/,""); }).filter(l=>l.trim());
}
async function readPdf(buf,opt){
  const L=await pdfLib();
  let doc; try{ doc=await L.getDocument({data:new Uint8Array(buf),isEvalSupported:false,useSystemFonts:true}).promise; }
  catch(e){ if(e&&e.name==="PasswordException") throw fail("That PDF is password-protected. Open it, save an unlocked copy, and add that."); throw fail("Couldn't open that PDF. It may be damaged."); }
  const out=[], blank=[];
  for(let i=1;i<=doc.numPages;i++){
    opt.progress&&opt.progress(`Reading page ${i} of ${doc.numPages}…`);
    const pg=await doc.getPage(i); const tc=await pg.getTextContent(); const lines=pageLines(tc.items);
    if(lines.join("").replace(/\s/g,"").length<25) blank.push(i);
    else out.push((doc.numPages>1?`## Page ${i}\n`:"")+lines.join("\n"));
  }
  const images=[];
  if(blank.length&&opt.images){ /* scanned pages: render them so Claude can read them */
    for(const i of blank.slice(0,MAX_IMG)){ opt.progress&&opt.progress(`Rendering scanned page ${i}…`);
      const pg=await doc.getPage(i), vp=pg.getViewport({scale:1}), sc=Math.min(2,1600/Math.max(vp.width,vp.height)), v2=pg.getViewport({scale:sc});
      const cv=document.createElement("canvas"); cv.width=Math.round(v2.width); cv.height=Math.round(v2.height);
      const cx=cv.getContext("2d"); cx.fillStyle="#fff"; cx.fillRect(0,0,cv.width,cv.height);
      await pg.render({canvasContext:cx,viewport:v2}).promise;
      images.push(await new Promise(r=>cv.toBlob(r,"image/jpeg",0.85))); }
  }
  return {text:out.join("\n\n").trim(),pages:doc.numPages,images,scanned:blank.length};
}

/* ---------- photos ---------- */
async function shrinkImage(file){
  try{ const bmp=await createImageBitmap(file); const sc=Math.min(1,1800/Math.max(bmp.width,bmp.height));
    const cv=document.createElement("canvas"); cv.width=Math.round(bmp.width*sc); cv.height=Math.round(bmp.height*sc);
    const cx=cv.getContext("2d"); cx.fillStyle="#fff"; cx.fillRect(0,0,cv.width,cv.height); cx.drawImage(bmp,0,0,cv.width,cv.height);
    return await new Promise(r=>cv.toBlob(r,"image/jpeg",0.85)); }
  catch(e){ throw fail("Couldn't open that picture. HEIC photos from an iPhone need to be exported as JPEG first."); }
}
async function transcribe(images,sample,name){
  const prompt=`These are ${images.length===1?"a photo or scan":images.length+" photos or scans"} of a student's study material ("${name}"). Transcribe ALL the text exactly, top to bottom, keeping headings, numbered and bulleted lists, tables (as | cell | rows) and any formulas (plain text). Handwriting too. For a diagram or chart, add one line in [brackets] saying what it shows. Output only the transcription, no commentary.`;
  const r=await sample(prompt,{images,modelTier:"default",cache:false});
  return String(r&&r.text||"").trim();
}

/* ---------- public: read one file ---------- */
async function read(file,opt){
  opt=opt||{}; const e=ext(file.name), name=file.name;
  if(file.size>MAX_BYTES) throw fail("That file is over 25 MB. Split it, or export just the pages you need.");
  if(["doc","ppt","xls"].includes(e)) throw fail(`Old .${e} files can't be read here. Open it and use Save As → .${e}x (or PDF), then add that.`);
  if(["pages","key","numbers"].includes(e)) throw fail("Apple iWork files can't be read here. Use File → Export To → PDF or Word, then add that.");
  let r;
  if(e==="pdf"||file.type==="application/pdf") r=await readPdf(await file.arrayBuffer(),opt);
  else if(e==="docx") r=await readDocx(await file.arrayBuffer());
  else if(e==="pptx") r=await readPptx(await file.arrayBuffer());
  else if(e==="xlsx") r=await readXlsx(await file.arrayBuffer());
  else if(IMG_EXT.includes(e)||e==="heic"||/^image\//.test(file.type)){
    if(!opt.images) throw fail("Reading photos needs Claude, which works when Study BOT is open in the Claude app or on claude.ai. A PDF or Word file works anywhere.");
    r={text:"",images:[await shrinkImage(file)],pages:1,photo:true};
  }
  else if(TEXT_EXT.includes(e)||/^text\//.test(file.type)||!e){
    let t=await file.text();
    if(e==="rtf") t=t.replace(/\\par[d]?/g,"\n").replace(/\{\\\*[^{}]*\}|\\[a-z]+-?\d* ?|[{}]/gi,"");
    if(e==="html"||e==="htm"){ const d=new DOMParser().parseFromString(t,"text/html"); d.querySelectorAll("script,style").forEach(x=>x.remove()); t=d.body?d.body.innerText||d.body.textContent:""; }
    r={text:t.replace(/\r\n?/g,"\n").trim()};
  }
  else throw fail(`.${e} files aren't supported. Use PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), text, or a photo.`);
  if(r.images&&r.images.length){
    if(!opt.sample) { if(!r.text) throw fail("This PDF is a scan with no text in it. Claude can read scans when Study BOT is open in the Claude app or on claude.ai."); }
    else { opt.progress&&opt.progress(r.photo?"Claude is reading the photo…":`Claude is reading ${r.images.length} scanned page${r.images.length===1?"":"s"}…`);
      const t=await transcribe(r.images,opt.sample,name); r.text=[r.text,t].filter(Boolean).join("\n\n"); r.transcribed=true; }
  }
  r.text=(r.text||"").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
  if(r.text.replace(/\s/g,"").length<3) throw fail("No readable text came out of that file.");
  delete r.images; if(r.photo) r.pages=0;
  return r;
}

/* split long text into chunks at headings or blank lines, so each Claude call stays focused */
function chunks(text,max){
  max=max||16000; if(text.length<=max) return [text];
  const parts=text.split(/\n(?=#{1,3} |\n)/), out=[]; let cur="";
  for(const p of parts){
    if(p.length>max){ if(cur) { out.push(cur); cur=""; } for(let i=0;i<p.length;i+=max) out.push(p.slice(i,i+max)); continue; }
    if((cur+"\n"+p).length>max){ out.push(cur); cur=p; } else cur=cur?cur+"\n"+p:p;
  }
  if(cur.trim()) out.push(cur);
  return out.map(s=>s.trim()).filter(Boolean);
}

/* ---------- the drop zone ---------- */
const ICO_DOC=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 17v-6M9 14l3-3 3 3"/></svg>`;
const ICO_X=`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
let wid=0;
function widget(host,o){
  o=o||{}; const id="fz"+(++wid); const docs=[]; let canImg=false;
  host.innerHTML=`<div class="fz" id="${id}">
    <label class="fz-drop" aria-describedby="${id}h"><input class="fz-inp" type="file" multiple accept="${ACCEPT}">${ICO_DOC}<div><b>${esc(o.label||"Add a study guide or notes file")}</b><span id="${id}h">Drop it here or <u>choose a file</u> · PDF, Word, PowerPoint, Excel, text<span class="fz-img"> or a photo</span></span></div></label>
    <ul class="fz-list" aria-live="polite"></ul></div>`;
  const root=host.querySelector(".fz"), drop=root.querySelector(".fz-drop"), inp=root.querySelector("input"), list=root.querySelector(".fz-list");
  const imgNote=()=>{ root.querySelector(".fz-img").hidden=!canImg; };
  (async()=>{ try{ const s=o.getSample&&await o.getSample(); if(s&&s.limits){ const l=await s.limits(); canImg=!!(l&&l.images); } }catch(e){} imgNote(); })();
  imgNote();
  const paint=()=>{
    list.innerHTML=docs.map(d=>`<li class="fz-doc ${d.status}" data-id="${d.id}">
      <span class="fz-ic">${d.status==="busy"?`<i class="spin" aria-hidden="true"></i>`:ICO_DOC}</span>
      <span class="fz-m"><b>${esc(d.name)}</b><small>${d.status==="busy"?esc(d.msg||"Reading…"):d.status==="err"?esc(d.msg):[d.photo?"photo":d.pages?`${d.pages} ${d.kind==="pptx"?"slide":d.kind==="xlsx"?"sheet":"page"}${d.pages===1?"":"s"}`:"",`${d.text.length.toLocaleString()} characters`,d.transcribed?"read by Claude":"",d.text.length>64000?"long: the first 64,000 characters are used":""].filter(Boolean).join(" · ")}</small></span>
      ${d.status==="ok"?`<button type="button" class="sb-ghost sm" data-pv>${d.open?"Hide text":"See text"}</button>`:""}
      <button type="button" class="pv-x" data-rm aria-label="Remove ${esc(d.name)}">${ICO_X}</button>
      ${d.open?`<pre class="fz-pre">${esc(d.text.slice(0,6000))}${d.text.length>6000?"\n…":""}</pre>`:""}</li>`).join("");
    list.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>{ const i=docs.findIndex(d=>d.id===b.closest("li").dataset.id); if(i>=0) docs.splice(i,1); paint(); o.onChange&&o.onChange(api); });
    list.querySelectorAll("[data-pv]").forEach(b=>b.onclick=()=>{ const d=docs.find(d=>d.id===b.closest("li").dataset.id); d.open=!d.open; paint(); });
  };
  async function add(files){
    for(const file of files){
      const d={id:"d"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:file.name,kind:ext(file.name),text:"",status:"busy",msg:"Reading…"};
      docs.push(d); paint(); o.onChange&&o.onChange(api);
      try{
        const s=o.getSample?await o.getSample():null;
        let imgs=false; if(s&&s.limits){ try{ const l=await s.limits(); imgs=!!(l&&l.images); }catch(e){} }
        const r=await read(file,{images:imgs,sample:imgs?s:null,progress:m=>{ d.msg=m; paint(); }});
        Object.assign(d,r,{status:"ok",msg:""});
      }catch(e){ d.status="err"; d.msg=e&&e.user?e.message:(e&&e.code?(e.code==="not_granted"?"Claude wasn't allowed to read it. Allow it from this page's permissions, or add a PDF or Word file.":e.code==="rate_limited"?"Too many requests just now. Wait a minute and add it again.":"Claude couldn't read it. Try again."):"Couldn't read that file."); }
      paint(); o.onChange&&o.onChange(api);
    }
  }
  /* The click lands on the real file input inside the label, so the browser opens its own picker with no scripted click.
     Where the page is top-level in Chrome or Edge, the picker opens in Downloads instead (other browsers don't let a page pick the folder). */
  let topLevel=false; try{ topLevel=window.top===window.self; }catch(e){}
  const fsPick=topLevel&&typeof window.showOpenFilePicker==="function";
  const pickFS=async()=>{ try{ const hs=await window.showOpenFilePicker({multiple:true,startIn:"downloads"}); add(await Promise.all(hs.map(h=>h.getFile()))); }catch(e){ if(!e||e.name!=="AbortError") inp.click(); } };
  drop.addEventListener("click",e=>{ if(fsPick){ e.preventDefault(); pickFS(); } });
  inp.addEventListener("keydown",e=>{ if(fsPick&&(e.key==="Enter"||e.key===" ")){ e.preventDefault(); pickFS(); } });
  inp.onchange=()=>{ const f=[...inp.files]; inp.value=""; add(f); };
  const zone=o.dropZone||root;
  zone.addEventListener("dragover",e=>{ if([...(e.dataTransfer&&e.dataTransfer.types||[])].includes("Files")){ e.preventDefault(); root.classList.add("over"); } });
  zone.addEventListener("dragleave",e=>{ if(!zone.contains(e.relatedTarget)) root.classList.remove("over"); });
  zone.addEventListener("drop",e=>{ if(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files.length){ e.preventDefault(); root.classList.remove("over"); add([...e.dataTransfer.files]); } });
  const api={
    docs:()=>docs.filter(d=>d.status==="ok"),
    busy:()=>docs.some(d=>d.status==="busy"),
    text:()=>docs.filter(d=>d.status==="ok").map(d=>`=== STUDY GUIDE FILE: ${d.name} ===\n${d.text.slice(0,64000)}`).join("\n\n"),
    names:()=>docs.filter(d=>d.status==="ok").map(d=>d.name),
    clear:()=>{ docs.length=0; paint(); },
    add
  };
  return api;
}
window.SBFILE={read,chunks,widget,esc};
})();
