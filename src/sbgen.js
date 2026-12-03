/* ================= SBGEN: write questions from a study guide on this device =================
   No Claude, no network, no permission prompt. It reads the guide's structure (headings, bullets, tables,
   "term: definition" lines, bold key terms, formulas, Q&A) and turns each part into the question kind that fits it. */
(()=>{
const STOP=new Set("a an the of to in on at for and or but is are was were be been being it its this that these those with as by from into than then so if not no do does did can could will would should may might must have has had you your we our they their he she his her them there here what which who whom whose when where why how all any each every some such more most other also very just only about over under between both either neither".split(" "));
const ADMIN=/\b(exam (date|time|room|location)|minutes to complete|scratch paper|calculator(s)? (is|are)? ?allowed|office hours|points?\)|bring (a|your)|due (date|on)|syllabus|room \d|seat|proctor|study tips?|how to (use|study) this guide|good luck)\b/i;
const CODE=/[;{}]|#include|std::|cout|cin\s*>>|=>|\bint main\b|\breturn 0\b|^\s*\/\//;
const clean=s=>String(s||"").replace(/\*\*/g,"").replace(/\s+/g," ").trim();
const words=s=>clean(s).toLowerCase().replace(/[^a-z0-9àèéìòù'\- ]/g," ").split(/\s+/).filter(w=>w&&!STOP.has(w)&&w.length>2);
const cap=(s,n)=>{ s=clean(s); return s.length>n?s.slice(0,n-1).replace(/\s+\S*$/,"")+"…":s; };
const hashS=s=>{ let h=5381; for(const ch of s) h=((h<<5)+h+ch.charCodeAt(0))|0; return (h>>>0).toString(36); };
const shuffled=(a,seed)=>{ a=a.slice(); let x=seed||7; for(let i=a.length-1;i>0;i--){ x=(x*9301+49297)%233280; const j=Math.floor(x/233280*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const JUNKHEAD=/^(page \d+( of \d+)?|\d+ of \d+|[A-E]( [A-E]){1,4}|true false|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2},? \d{4}.*|.*@\w+.*|.*[=σμ²√∑±≤≥].*|copyright.*|©.*|answer key.*|name:? ?_*|date:? ?_*|place date here)$/i;
const isBullet=l=>/^\s*([-•*▪◦●–]|\d{1,2}[.)]|[a-z][.)])\s+/.test(l);
const unBullet=l=>l.replace(/^\s*([-•*▪◦●–]|\d{1,2}[.)]|[a-z][.)])\s+/,"").trim();
const isTable=l=>/^\|.*\|$/.test(l.trim());
const cells=l=>l.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());

/* ---------- 1. structure: sections under headings ---------- */
function looksHeading(l,next){
  const t=clean(l); if(!t||t.length>64||isBullet(l)||isTable(l)) return false;
  if(/[.,;:!?]$/.test(t)||/^\d+$/.test(t)||CODE.test(t)||JUNKHEAD.test(t)) return false;
  if((t.match(/[A-Za-zÀ-ÿ]{2,}/g)||[]).length<1||(t.replace(/[^0-9]/g,"").length>t.length*0.25)) return false;
  const w=t.split(" "); if(w.length>9) return false; if(w.length>3&&STOP.has(w[w.length-1].toLowerCase())) return false;
  if(!/^[A-Z0-9ÀÈÉÌÒÙ]/.test(t)) return false;
  const titleish=w.filter(x=>/^[A-Z0-9ÀÈÉÌÒÙ(]/.test(x)).length>=Math.ceil(w.length*0.5)||/^(chapter|unit|part|section|lecture|module|topic|week)\b/i.test(t)||/^\d+(\.\d+)*\.?\s+[A-Z]/.test(t);
  return titleish&&!!next&&clean(next).length>0;
}
/* "4 Congiuntivo presente: formation" → "Congiuntivo presente: formation"; "1 · Present subjunctive" → "Present subjunctive" */
const headName=t=>cap(clean(t.replace(/\u2063/g,"")).replace(/^(front|back|side [ab12])\s*[:·–—-]\s*/i,"").replace(/^(\d+(\.\d+)*|[IVX]+|[A-Z])\s*[.)·:–—-]?\s+(?=\S)/,"").replace(/\s*\((examples? below|see below|continued|cont\.?)\)\s*$/i,""),70);
function sections(text){
  const raw=String(text||"").split("\n").map(l=>l.replace(/\s+$/,""));
  const lines=raw.map(l=>l.replace(/^(\s*)(Speaker notes|Notes)\s*:\s*/i,"$1")).flatMap(l=>{ /* "pollution · l'ambiente — the environment": several facts on one line */
      const parts=l.split(/\s+·\s+/); return parts.length>1&&parts.every(x=>x.trim().split(" ").length>=2)&&!/^#/.test(l)?parts.map(x=>(isBullet(l)?"- ":"")+unBullet(x)):[l]; }).filter(l=>l.trim()&&!/^#{1,3}\s*(Page|Sheet)\s+\d+\s*$/i.test(l.trim())&&!/^===\s*(FILE|STUDY GUIDE FILE|TYPED NOTES)/.test(l)&&!/embedded link|click (on|here)|youtube|mac users|place date here|^\W*day \d+\W*$/i.test(l));
  /* each file (marked "# \u2063name") decides on its own whether it has real headings */
  const mdAt=[]; { let st=0; const flush=e=>{ const n=lines.slice(st,e).filter(l=>/^#{1,3} /.test(l)&&!/\u2063/.test(l)&&!/^#{1,3} (Page|Sheet) \d+/.test(l)).length; for(let k=st;k<e;k++) mdAt[k]=n; };
    lines.forEach((l,k)=>{ if(/\u2063/.test(l)&&k>st){ flush(k); st=k; } }); flush(lines.length); }
  const out=[]; let cur={title:"",level:1,lines:[]};
  const push=()=>{ if(cur.lines.length||cur.title) out.push(cur); };
  let stop=false;
  lines.forEach((l,i)=>{ if(stop) return;
    if(/^(#{1,3}\s*)?(answer key|answers to (the )?self[- ]tests?|soluzioni)\s*:?\s*$/i.test(clean(l.replace(/^#+\s*/,"")))&&i>lines.length*0.3){ stop=true; return; }
    let m=l.match(/^(#{1,3}) (.*)$/);
    if(m){ let t=clean(m[2].replace(/^Slide \d+:?\s*/,"").replace(/^Page \d+\s*/,"")); const slide=/^Slide \d+/.test(m[2]);
      if(!t||JUNKHEAD.test(t)||(slide&&(/^[a-z]/.test(t)||t.split(" ").length>9||/:\s/.test(t)&&t.length>40))){ if(t) cur.lines.push(t); return; } push(); cur={title:headName(t),level:/\u2063/.test(l)?2:m[1].length,lines:[]}; return; }
    if(mdAt[i]<2&&looksHeading(l,lines[i+1])){ push(); cur={title:headName(l),level:2,lines:[]}; return; }
    cur.lines.push(l);
  });
  push();
  out.forEach(x=>{ if(/\b(study guide|exam \d+|review sheet|study sheet|cheat sheet)\b/i.test(x.title)) x.title="General"; });
  for(let i=out.length-1;i>0;i--){ const j=out.findIndex(x=>x.title&&x.title.toLowerCase()===out[i].title.toLowerCase()); if(j>-1&&j<i){ out[j].lines=out[j].lines.concat(out[i].lines); out.splice(i,1); } }
  { const ak=out.findIndex((x,i)=>i>0&&/^(answer key|answers|solutions|key)\b/i.test(x.title)); if(ak>0) out.splice(ak); }
  for(let i=out.length-1;i>0;i--){ if(/^(self[- ]?test|practice( exam| test| questions| problems)?|part [A-H]\b|quiz|exercises?|esercizi|check yourself|try it|short writing)/i.test(out[i].title)){ out[i-1].lines=out[i-1].lines.concat(out[i].lines); out.splice(i,1); } }
  /* a section titled only "Example(s)" belongs to the one before it */
  for(let i=out.length-1;i>0;i--){ if(/^(examples?|practice|solution|answers?|notes?|traps|tips?)$/i.test(out[i].title)){ out[i-1].lines=out[i-1].lines.concat(out[i].lines); out.splice(i,1); } }
  /* a guide title with nothing under it, and admin-only sections, carry no questions */
  return out.filter(s=>s.lines.length&&!(s.lines.every(l=>ADMIN.test(l)))&&!(s.title&&(ADMIN.test(s.title)||/complete sentences|lose credit|exit ticket|^(do now|warm[- ]up|agenda|objectives|learning objectives)$|questions?\s*\(\d+\s*points?\)|^exam (notes|info|format|details)|^(how to study|about this guide)/i.test(s.title))));
}

/* ---------- 2. facts in a section ---------- */
const BADTERM=/^(note|notes|example|examples|worked example|e\.g|i\.e|tip|tips|hint|answer|answers|correct answer|question|questions|why|how|what|step \d+|steps?|warning|important|remember|key|key idea|see|source|ex|vs|total|date|time|name|covers|result|results|speaker notes|experiment|summary|overview|goal|goals|purpose|format|definition|meaning|rule|rules|trap|traps|watch out|careful|common mistake|mistake|practice|solution|check|answer key|self-test|review|recap|also|instead|today|why it matters|advantages?|disadvantages?|pros|cons|benefits?|drawbacks?|shows|back|front|person|people|rispondi|vocabulary|imperative|the structure|the tricky part|the big idea|a note on notation|potential .*|once .*|add|never|always|use|avoid|don't|do not|everyone else)$/i;
const BADSTART=/^(once|after|before|while|as|since|until|unless|although|whether|now|first|next|finally|ex\.?|e\.g|\W*\d+%|these|this|that|those|it|its|they|there|here|for|in|on|at|by|with|from|if|when|because|so|but|and|or|then|also|note|a useful|one|each|every|all|some|most|many|both|only|why|how|what|which|who)\b/i;
const BADSTART_LOOSE=/^(these|this|that|those|it|its|they|there|here|ex\.?|e\.g|note|also|one|each|every|some|most|many|both|why|how|what|which|who|when|if|because|so|but|and|or|then|first|next|finally|now)\b/i;
const BADPHRASE=/^(for example|for instance|in addition|in other words|in short|in general|as a result|on the other hand|at the end|in this case|by contrast|in contrast)$/i;
function termOK(t,bold,loose){ t=clean(t).replace(/^[-–—•·*:\s\d.)]+/,""); if(BADPHRASE.test(t)) return false;
  if(loose&&t.split(" ").length<=3&&!BADSTART_LOOSE.test(t)) bold=true; if(/[~<>≤≥σμ²√∑±"“”]/.test(t)) return false; if(t.length<2||t.length>60) return false; if(BADSTART_LOOSE.test(t)||(!(loose&&t.split(" ").length<=3)&&BADSTART.test(t))||/['’]s\s|['’]$/.test(t)) return false;
  if(!/^[A-Za-zÀ-ÿ0-9"“'(]/.test(t)||/[→?=]/.test(t)) return false;
  if(!bold&&t.split(" ").length>4&&t.split(" ").filter(w=>/^[A-ZÀ-Ý]/.test(w)).length<t.split(" ").length*0.6) return false; const w=t.split(" "); if(w.length>7) return false; if(BADTERM.test(t)) return false; if(/^\d+([.,]\d+)?$/.test(t)) return false; if(CODE.test(t)) return false; if(/[.!?]$/.test(t)) return false; return true; }
function defOf(line){
  const l=unBullet(line).replace(/^\*\*(.+?)\*\*\s*/,"**$1** ");
  let m;
  const okDef=d=>{ d=clean(d); if(/[,;:(]$|\b(so|and|or|but|the|a|of|to|for|with|is|are)$/i.test(d)||/^["”)]/.test(d)) return false; const letters=(d.match(/[A-Za-zÀ-ÿ]/g)||[]).length; return d.length>=8&&letters>=d.length*0.55&&(d.match(/\$?\d[\d,.]*/g)||[]).length<=3; };
  const T=t=>clean(t).replace(/^[-–—•·*:\s\d.)]+/,"");
  if((m=l.match(/^\*\*(.{2,60}?)\*\*\s*[:–—=-]?\s*(.{8,})$/))&&termOK(m[1],true)&&okDef(m[2])) return {term:T(m[1]),def:clean(m[2]).replace(/^[:–—=-]\s*/,""),bold:true};
  const r=defOf2(l,m,okDef,T,isBullet(line)); return r;
}
function defOf2(l,m,okDef,T,bul){
  if((m=l.match(/^([^:]{2,60}?)\s*:\s+(.{8,})$/))&&termOK(m[1],false,bul)&&!/^https?$/i.test(m[1])&&okDef(m[2])&&(/^[A-ZÀ-Ý0-9"“(]/.test(T(m[1]))||bul&&T(m[1]).split(" ").length<=4)&&!/^\d/.test(clean(m[2]))) return {term:T(m[1]),def:clean(m[2])};
  if((m=l.match(/^(.{2,60}?)\s+[–—]\s+(.{8,})$/))&&termOK(m[1],false,bul)&&okDef(m[2])) return {term:T(m[1]),def:clean(m[2])};
  if((m=l.match(/^(.{2,50}?)\s+-\s+(.{8,})$/))&&termOK(m[1],false,bul)&&okDef(m[2])) return {term:T(m[1]),def:clean(m[2])};
  if((m=l.match(/^(?:(?:A|An|The)\s+)?(.{2,50}?)\s+(is defined as|refers to|is when|is the|is a|is an|are the|are|means|describes|measures)\s+(.{10,})$/i))&&termOK(m[1])&&m[1].split(" ").length<=5&&/^[A-Z"“(]/.test(l)&&okDef(m[3])){
    const verb=m[2].toLowerCase(); const def=(/^(is the|is a|is an|are the)$/.test(verb)?verb.replace(/^(is|are) /,"")+" ":"")+m[3];
    return {term:T(m[1]),def:clean(def),soft:true};
  }
  return null;
}
function formulaOf(line){
  const l=clean(unBullet(line)); if(CODE.test(line)||l.length>140) return null;
  const m=l.match(/^(?:([A-Za-z][^=]{0,40}?):\s*)?([^=]{1,30}?)\s*=\s*([^=]{2,90})$/); if(!m) return null;
  const lhs=m[2].trim().replace(/^\d+\s+/,""), rhs=m[3].trim().replace(/[.;]$/,"");
  if(/\s{2,}/.test(line.replace(/^\s+/,""))||/^(ex\b|e\.g|heat|step)/i.test(lhs)||/["”(]/.test(lhs)&&!/\)/.test(lhs)||/[a-z]{3,}\.?\s*$/i.test(lhs)&&/[(]$/.test(lhs)) return null;
  if((rhs.match(/\(/g)||[]).length!==(rhs.match(/\)/g)||[]).length||(lhs.match(/\(/g)||[]).length!==(lhs.match(/\)/g)||[]).length) return null;
  if(/[a-z]{4,}\s+[a-z]{4,}\s+[a-z]{4,}/i.test(rhs)&&!/[+\-*/×÷^√]/.test(rhs)) return null;
  if(/[.?!]\s+\w/.test(rhs)) return null;
  if(!/[A-Za-zμσβαπΔλ]/.test(lhs)||lhs.split(" ").length>5) return null;
  if(!/[+\-*/×÷^√()%Σ]|\b[A-Za-z]\b/.test(rhs)) return null;
  if(/\$\s?\d/.test(rhs)||(rhs.match(/\d+([.,]\d+)?/g)||[]).length>=3&&!/\b[a-zA-Zμσ]\b/.test(rhs.replace(/\d/g,""))) return null;
  if(rhs.split(" ").length>14) return null;
  return {name:m[1]?clean(m[1]):lhs,lhs,rhs};
}

/* ---------- 3. items ---------- */
function build(text,opt){
  opt=opt||{};
  const secs=sections(text); const items=[], seen=new Set(), topics=[];
  const add=(it,sec)=>{ const k=clean(it.p).toLowerCase(); if(seen.has(k)) return false; seen.add(k); it.topic=sec.title||opt.fallbackTopic||"From your guide"; it.why=it.why||(sec.title?`From your study guide: ${sec.title}.`:"From your study guide."); it.offline=true; items.push(it); return true; };
  const allDefs=[];
  secs.forEach(sec=>{ sec.defs=[]; sec.forms=[]; sec.qa=[]; sec.bul=[]; sec.prose=[]; sec.tables=[]; sec.bold=new Set();
    let tbl=null;
    sec.lines.forEach((l,i)=>{
      (l.match(/\*\*([^*]{2,60})\*\*/g)||[]).forEach(b=>{ const t=clean(b); if(termOK(t)) sec.bold.add(t); });
      if(isTable(l)){ const c=cells(l); if(!tbl){ tbl={head:c,rows:[]}; sec.tables.push(tbl); } else tbl.rows.push(c); return; } tbl=null;
      if(ADMIN.test(l)) return;
      const t=clean(unBullet(l));
      if(/\?$/.test(t)&&t.length>=12&&t.length<=220){ const nx=sec.lines[i+1]; const ans=nx&&!/\?\s*$/.test(clean(nx))&&!isTable(nx)&&!/^#/.test(nx)?clean(unBullet(nx).replace(/^(answer|a)\s*[:.)-]\s*/i,"")):""; sec.qa.push({q:t,a:ans&&!/^(answer|a)\s*[:.)-]?\s*$/i.test(ans)&&!/^(day \d+|place date here|.*exit ticket.*|keep it ethical\.?|if yes,? then.*)$/i.test(ans)&&ans.split(" ").length>=2?ans:""}); return; }
      const f=formulaOf(l); if(f){ sec.forms.push(f); return; }
      const d=defOf(l); if(d&&!CODE.test(l)){ d.sec=sec; sec.defs.push(d); allDefs.push(d); return; }
      if(isBullet(l)&&t.length>=3&&t.length<=180&&!CODE.test(l)) sec.bul.push(t);
      else if(t.length>=30&&!CODE.test(l)) sec.prose.push(t);
    });
  });
  const allTerms=[...new Set(allDefs.map(d=>d.term))]; const used={};
  const mcMode=/multiple choice|true\/false|mc\b/i.test(text.slice(0,4000)+" "+(opt.prod||[]).join(" "));
  secs.forEach((sec,si)=>{
    const before=items.length;
    if(sec.title) topics.push({name:sec.title,u:""});
    /* definitions: recall the meaning, then recognize the term */
    sec.defs.forEach((d,di)=>{
      const def=cap(d.def,240);
      add({k:"card",p:/[A-Z]{2,}/.test(d.term)&&d.term.length<=8?`What does ${d.term} stand for or mean?`:`What is ${d.term}?`,a:def},sec);
      const others=allTerms.filter(t=>t!==d.term&&!def.toLowerCase().includes(t.toLowerCase()));
      if(others.length>=3&&(mcMode||di%2===0)){
        const same=sec.defs.map(x=>x.term).filter(t=>t!==d.term), pool=[...new Set(same.concat(shuffled(others,hashS(d.term))))].filter(t=>t!==d.term).slice(0,3);
        const opts=shuffled([d.term,...pool],hashS(def)); add({k:"mc",p:`Which term matches: “${cap(def,180)}”`,opts,ans:opts.indexOf(d.term),why:`${d.term}: ${cap(def,200)}`},sec);
      } else if(d.term.length<=40&&def.length<=200){
        add({k:"card",p:`Name the term: “${def}”`,a:d.term,acc:[d.term]},sec);
      }
      if(mcMode&&di%3===1&&sec.defs.length>=2){ const o=sec.defs[(di+1)%sec.defs.length]; if(o.term!==d.term){ add({k:"mc",p:`True or false: ${o.term} — ${cap(def,170)}`,opts:["True","False"],ans:1,why:`False. That describes ${d.term}. ${o.term}: ${cap(o.def,160)}`},sec); } }
    });
    /* tables: each row becomes a fact per column */
    sec.tables.forEach(tb=>{ if(!tb.rows.length||tb.head.length<2) return;
      const vals=tb.rows.flatMap(r=>r.slice(1)).map(clean).filter(Boolean); const numeric=vals.filter(v=>/^[\s$€£()+\-−=×x%.,\d UF]+$/.test(v)).length;
      if(!vals.length||numeric>vals.length*0.4) return;
      if(!clean(tb.head[0])) tb.head[0]="Item";
      tb.rows.slice(0,25).forEach((r,ri)=>{ const key=clean(r[0]); if(!key||key.length>80) return;
        for(let j=1;j<Math.min(r.length,tb.head.length);j++){ const v=clean(r[j]); if(!v||v.length>220||v==="-"||/^[\s$€£()+\-−=×%.,\d]+$/.test(v)||!clean(tb.head[j])) continue;
          if(tb.made>=24) break; tb.made=(tb.made||0)+1;
          add({k:"card",p:`${clean(tb.head[0])} “${key}”: what's the ${clean(tb.head[j]).toLowerCase()}?`,a:v,acc:v.length<=30?[v]:undefined},sec); }
        if(r.length===2&&tb.rows.length>=4&&ri%2===0){ const v=clean(r[1]); const others=tb.rows.map(x=>clean(x[0])).filter(x=>x&&x!==key);
          if(v&&others.length>=3&&v.length<=180){ const opts=shuffled([key,...shuffled(others,ri+3).slice(0,3)],hashS(v)); add({k:"mc",p:`Which ${clean(tb.head[0]).toLowerCase()} goes with: “${v}”`,opts,ans:opts.indexOf(key),why:`${key}: ${v}`},sec); } }
      });
    });
    /* "pre-test loops (e.g., while, for)" → give an example */
    sec.bul.concat(sec.prose).forEach(t=>{ const m=t.match(/\b([A-Za-z][\w\- ]{2,70}?)\s*\((?:e\.g\.?,?|such as|like|for example,?)\s*([^()]{2,80})\)/i); if(!m) return;
      let what=clean(m[1]); const u=what.match(/\b(?:using|with|of|between|like|such as)\s+(.+)$/i); if(u) what=u[1];
      what=what.replace(/^(understanding|recognizing|using|applying|managing|differentiating|identifying|knowing|the|a|an|structure and purpose of|syntax and usage of)\s+/ig,"").split(" ").slice(-5).join(" "); if(what.length<3||STOP.has(what.toLowerCase())) return;
      add({k:"card",p:`Give an example of ${what}.`,a:clean(m[2]),acc:clean(m[2]).split(/,|\bor\b|\band\b/).map(x=>x.trim()).filter(x=>x&&x.length<25)},sec); });
    /* formulas */
    sec.forms.forEach(f=>add({k:"card",p:f.name!==f.lhs?`Write the formula for ${f.name}: ${f.lhs} = ?`:`Complete the formula: ${f.lhs} = ?`,a:`${f.lhs} = ${f.rhs}`,acc:[f.rhs,`${f.lhs}=${f.rhs}`.replace(/\s+/g,"")]},sec));
    /* learning objectives: "Know what a function prototype is" → "What is a function prototype?" */
    const objs=sec.bul.concat(sec.prose.filter(p=>p.length<160)).flatMap(b=>b.split(/(?<=\S)\s+(?=(?:Know|Be able to|How to|Understand|Explain|Describe|Identify|Compare|Recognize|Apply|Applying|Using|Formatting|Differentiating)\b)/));
    let nObj=0; objs.forEach(b=>{ if(nObj>=6) return; let m, q=null; b=clean(b).replace(/\s*\([^)]*$/,"").replace(/[.;,]$/,"");
      if((m=b.match(/^(?:know|understand|be able to (?:tell|explain|say)|explain)\s+what\s+(.{3,70}?)\s+(is|are|does|do|means?)$/i))) q=`What ${m[2]==="is"||m[2]==="are"?m[2]:m[2].replace(/s$/,"")} ${m[1]}${/do|mean/.test(m[2])?" do":""}?`.replace(/ do do/," do");
      else if((m=b.match(/^(?:know\s+|be able to\s+|understand\s+)?how to\s+(.{4,90})$/i))) q=`How do you ${m[1]}?`;
      else if((m=b.match(/^be able to\s+(.{4,90})$/i))) q=`Explain how to ${m[1]}.`;
      else if((m=b.match(/^(?:know|understand)\s+(?:the\s+)?(difference between .{4,80}|when to .{4,80}|why .{4,80})$/i))) q=`Explain ${m[1]}.`;
      else if((m=b.match(/^(applying|using|formatting|differentiating between|identifying|recognizing|comparing|writing|declaring|implementing)\s+(.{4,100})$/i))) q=`How would you go about ${m[1].toLowerCase()} ${m[2].replace(/\s*\(.*?\)/g,"")}?`;
      if(q){ q=q.replace(/(How do you|how to) ([A-Z])([a-z])/g,(x,a,b,c)=>`${a} ${b.toLowerCase()}${c}`); if(/\s{2}|\(\s*$|\b(to|of|for|in|the|and|or|between|when it comes to)[?.]$/i.test(q)) q=null; }
      if(q&&q.length<=150&&add({k:"open",p:q,pts:[`Check your answer against “${sec.title||"your guide"}” in your notes.`,cap(b,140)],a:"",mode:"type",selfOnly:true},sec)) nObj++; });
    /* the guide's own questions */
    sec.qa.forEach(q=>{ if(q.a) add({k:"card",p:q.q,a:cap(q.a,260)},sec);
      else if(/\byou\b/i.test(q.q)&&!/^(what|how|why|explain|describe|name|list|which|when|who)\b/i.test(q.q)||/^(so|did|any questions)\b/i.test(q.q)) return;
      else { const pts=sec.bul.concat(sec.defs.map(d=>`${d.term}: ${cap(d.def,90)}`)).concat(sec.prose.map(p=>cap(p,110))).slice(0,4);
        add({k:"open",p:q.q,pts:pts.length?pts:[`Check your answer against “${sec.title}” in the guide.`],mode:"type",selfOnly:true},sec); } });
    /* lists: recall the whole set */
    if(sec.bul.length>=3){ const kind=(sec.title.match(/\b(types?|kinds?|steps?|stages?|causes?|reasons?|factors?|advantages?|disadvantages?|benefits?|rules?|properties|characteristics|principles|functions?|components?|features?)\b/i)||[])[0];
      add({k:"open",p:kind?`List the ${sec.title.toLowerCase().includes(kind.toLowerCase())?sec.title:kind+" of "+sec.title}${sec.bul.length<=6?` (${sec.bul.length})`:""}.`:`From memory: what are the key points of ${sec.title||"this section"}?`,pts:sec.bul.slice(0,6).map(b=>cap(b,120)),a:sec.bul.slice(0,6).map(b=>cap(b,80)).join("; "),mode:"type",selfOnly:true},sec); }
    /* fill in the blank on key sentences: blank a bold term, a defined term, a number, or a heading word */
    const keys=[...sec.bold, ...allTerms].filter(t=>t.length>=3).sort((a,b)=>b.length-a.length);
    let cloze=0; const sents=sec.prose.concat(sec.bul.filter(b=>b.length>=40));
    for(const s0 of sents){ if(cloze>=(sec.defs.length?1:3)) break;
      const s=clean(s0); if(/_{2,}|\.{3}|…/.test(s)||(s.match(/\d[\d,.]*/g)||[]).length>=3||/^\d+\.\s|\s·\s\d/.test(s)) continue;
      let hit=keys.find(k=>(used[k.toLowerCase()]||0)<2&&new RegExp(`(^|[^\\w])${k.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}([^\\w]|$)`,"i").test(s)&&k.length<s.length*0.6);
      if(hit&&(hit.split(" ").length>4||new RegExp("^"+hit.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i").test(s)&&hit.split(" ").length===1)) hit=null;
      if(!hit){ const m=s.match(/\b\d+(?:[.,]\d+)?\s?(?:%|percent|years?|days?|months?|hours?|minutes?|°[CF]?|mg|kg|km|m|g)\b|\b(1[5-9]\d\d|20\d\d)\b/); if(m) hit=m[0]; }
      if(!hit) continue;
      const blanked=s.replace(new RegExp(`(^|[^\\wÀ-ÿ])${hit.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}(?=[^\\wÀ-ÿ]|$)`,"i"),"$1_____");
      if(blanked===s||blanked.length<25||s.split(" ").length<7||/^_____[.:]/.test(blanked)||clean(blanked).startsWith("_____ ")&&hit.split(" ").length===1&&hit.length<6) continue;
      if(add({k:"card",p:`Fill in the blank: ${cap(blanked,260)}`,a:hit,acc:[hit]},sec)){ cloze++; used[hit.toLowerCase()]=(used[hit.toLowerCase()]||0)+1; }
    }
    /* every topic gets at least one question */
    if(items.length===before&&sec.title){ const pts=sec.bul.concat(sec.prose).slice(0,4).map(x=>cap(x,120));
      if(pts.length) add({k:"open",p:`Explain ${sec.title} in your own words.`,pts,a:pts.join(" "),mode:"type",selfOnly:true},sec); }
    sec.n=items.length-before;
  });
  return {secs:secs.map(s=>({title:s.title,level:s.level,n:s.n,words:words(s.title+" "+s.lines.slice(0,6).join(" "))})),topics:topics.filter(t=>items.some(i=>i.topic===t.name)||true),items};
}

/* ---------- 4. units: guide headings, or the class's own units when they match ---------- */
function unitsFor(res,existing,guideName){
  const secs=res.secs.filter(s=>s.title); const units=[], map={};
  const ex=(existing||[]).map(u=>({u,w:new Set(words(u.name+" "+(u.blurb||"")))}));
  const lvl=Math.min(...secs.map(s=>s.level).concat([9]));
  const blurb=guideName?`From ${cap(guideName,40)}`:"From your study guide";
  /* sections that match one of the class's units go there */
  const rest=[];
  secs.forEach(s=>{ const sw=new Set(words(s.title)); let best=null,bs=0;
    ex.forEach(e=>{ let n=0; sw.forEach(w=>{ if(e.w.has(w)) n++; }); const sc=n/Math.max(1,Math.min(sw.size,e.w.size)); if(sc>bs){ bs=sc; best=e.u; } });
    if(best&&bs>=0.5) map[s.title]=best.id; else rest.push(s); });
  /* the rest: top-level headings start groups; at most 7 units, split evenly by question count */
  const groups=[]; rest.forEach(s=>{ if(s.level===lvl||!groups.length) groups.push([s]); else groups[groups.length-1].push(s); });
  const MAX=7; let parts=groups;
  if(groups.length>MAX){ const w=g=>g.reduce((a,s)=>a+Math.max(1,s.n||1),0), total=groups.reduce((a,g)=>a+w(g),0), per=total/MAX;
    parts=[]; let cur=[], acc=0; groups.forEach((g,i)=>{ cur=cur.concat(g); acc+=w(g); const left=groups.length-i-1, slots=MAX-parts.length-1;
      if((acc>=per&&slots>0)||left<=slots-0&&left>0&&left===slots){ parts.push(cur); cur=[]; acc=0; } });
    if(cur.length) parts.push(cur); }
  parts.forEach(g=>{ const first=g[0].title, last=g[g.length-1].title;
    const name=g.length===1||groups.length<=MAX?first:cap(`${first} – ${last}`,60);
    const u={id:"g"+hashS(first+units.length),name:cap(name,60),blurb:g.length>1?cap(g.map(s=>s.title).join(", "),140):blurb}; units.push(u);
    g.forEach(s=>{ map[s.title]=u.id; }); });
  if(!units.length&&!Object.keys(map).length){ units.push({id:"g"+hashS(guideName||"guide"),name:cap(guideName||"Study guide",48),blurb:"From your study guide"}); }
  const fallback=(units[0]||{}).id||(existing&&existing[0]&&existing[0].id);
  res.items.forEach(it=>{ it.u=map[it.topic]||fallback; });
  res.topics.forEach(t=>{ t.u=map[t.name]||fallback; });
  return units;
}
/* pick n items spread across topics (n=0: everything, up to cap) */
function pick(items,n,capN){
  if(!n){ if(items.length<=(capN||90)) return items; n=capN||90; }
  const by={}; items.forEach(i=>(by[i.topic]=by[i.topic]||[]).push(i)); const keys=Object.keys(by), out=[]; let more=true;
  while(out.length<n&&more){ more=false; for(const k of keys){ const x=by[k].shift(); if(x){ out.push(x); more=true; if(out.length>=n) break; } } }
  return out;
}

/* ---------- 5. Italian: vocab pairs and fill-ins from the guide ---------- */
const ART=/^(?:(?:il|lo|la|i|gli|le|un|uno|una)\s+|(?:l|un|dell|all|nell)['’]\s*)/i;
const ITA_HINT=/\b(che|di|non|sono|è|essere|avere|della|delle|degli|nel|nella|per|con|una|perché|anche|molto|questo|quello|io|tu|lui|lei|noi|voi|loro|mi|ti|si|ci|vi)\b|[àèéìòù]/i;
function itSide(s){ s=clean(s); if(!s||s.length>45) return false; if(ART.test(s)) return true; if(/^[a-zàèéìòù']+(are|ere|ire|arsi|ersi|irsi|rre)\b/i.test(s)&&s.split(" ").length<=3) return true; return /[àèéìòù]/.test(s)&&s.split(" ").length<=4; }
const EN_HINT=/\b(the|with|and|of|is|are|use|uses|verb|verbs|subject|form|forms|when|after|before|this|that|which|your|you)\b/gi;
function enSide(s){ s=clean(s); return !!s&&s.length<=70&&/^[a-z(]/i.test(s)&&!/[àèéìòù]/.test(s)&&!ITA_HINT.test(s.replace(/\b(a|in|per|con|di)\b/g,""))&&(/^(the|a|an|to)\s/i.test(s)||s.split(" ").length<=8); }
/* a real vocab pair: an Italian noun with its article, or an infinitive glossed "to …" */
function vpair(it,en){ it=clean(it); en=clean(en); if(!enSide(en)) return false;
  if(ART.test(it)&&it.split(/[\s/;]+/).length<=5) return true;
  return /^[a-zàèéìòù']+(are|ere|ire|arsi|ersi|irsi|rre)\b/i.test(it)&&/^to\s/i.test(en)&&it.split(" ").length<=3; }
function italian(text){
  const secs=sections(text); const vocab=[], fill=[], seenV=new Set();
  const TENSE=[[/congiuntivo passato|past subjunctive/i,"congiuntivo passato"],[/congiuntivo|subjunctive/i,"congiuntivo presente"],[/condizionale|conditional/i,"condizionale presente"],[/imperativo|imperative|commands?\b/i,"imperativo"],[/imperfetto|imperfect/i,"imperfetto"],[/passato prossimo/i,"passato prossimo"],[/futuro|future/i,"futuro"]];
  let ctx="", ctxLvl=9;
  secs.forEach(sec=>{
    const tm=TENSE.find(([re])=>re.test(sec.title||""));
    if(tm){ ctx=tm[1]; ctxLvl=sec.level; } else if(sec.level<=ctxLvl&&sec.level<=1) { ctx=""; ctxLvl=9; }
    const tense=ctx;
    const pairs=[]; let head=null;
    sec.lines.forEach(l=>{
      if(isTable(l)){ const c=cells(l).map(clean); if(!head){ head=c; if(!(itSide(c[0])&&enSide(c[1]))&&!(itSide(c[1])&&enSide(c[0]))) return; }
        if(c.length>=2){ if(vpair(c[0],c[1])) pairs.push([c[0],c[1]]); else if(vpair(c[1],c[0])) pairs.push([c[1],c[0]]); } return; }
      head=null;
      const t=clean(unBullet(l)); const m=t.match(/^(.{2,45}?)\s*(?:[–—=:]|\s-\s|\t|→)\s*(.{2,60})$/); if(!m) return;
      const a=m[1].replace(/[()]/g,"").trim(), b=m[2].replace(/\s*\(.*?\)\s*$/,"").trim();
      if(vpair(a,b)) pairs.push([a,b]); else if(vpair(b,a)) pairs.push([b,a]);
    });
    pairs.slice().forEach(([it,en],k)=>{ const a=it.split(/\s*;\s*/), b=en.split(/\s*;\s*/); if(a.length>1&&a.length===b.length){ pairs[k]=null; a.forEach((x,j)=>pairs.push([x,b[j]])); } });
    pairs.filter(Boolean).forEach(([it,en])=>{ it=it.replace(/’/g,"'").replace(/\s*\(.*?\)\s*$/,""); const key=it.toLowerCase(); if(seenV.has(key)) return; seenV.add(key);
      const p=ART.test(it)?"n":/(are|ere|ire|arsi|ersi|irsi|rre)$/i.test(it.split(" ")[0])?"v":"x";
      vocab.push({en:en.replace(/^(a|an)\s+/i,"").trim(),it:it.split(/\s*\/\s*/).filter(x=>x&&x.replace(ART,"").length>2).map(x=>/^(il|lo|la|l'|i|gli|le)\b/i.test(x)||!ART.test(it)?x:(it.match(ART)||[""])[0]+x),p,nt:"",topic:sec.title||"Vocab"}); });
    /* conjugation tables: header with io/tu/noi/voi/loro → "voi ___ (fare)" */
    const PR=["io","tu","lui","lei","noi","voi","loro"]; let th=null, made=0;
    sec.lines.forEach(l=>{ if(!isTable(l)){ th=null; return; } const c=cells(l).map(clean);
      if(!th){ const hits=c.map(h=>PR.find(p=>h.toLowerCase().split(/[\/\s,]+/)[0]===p)||null); th=hits.filter(Boolean).length>=3?hits:"no"; return; }
      if(th==="no"||made>=30) return; const inf=clean(c[0].replace(/^-(are|ere|ire)\s*:\s*/i,"")).split(/[\s(]/)[0];
      if(!/^[a-zàèéìòù']+(are|ere|ire|rre|arsi|ersi|irsi)$/i.test(inf)) return;
      th.forEach((pr,j)=>{ if(!pr||j===0) return; const v=clean(c[j]||""); if(!v||v.startsWith("-")||v.split(" ").length>3||/[;=→]/.test(v)) return;
        const che=/congiuntivo/.test(tense)?"che ":"";
        fill.push({q:`${che}${pr} ___ (${inf})`,a:v.split(/\s*\/\s*/).map(x=>x.toLowerCase()),cue:tense||(sec.title?cap(sec.title.replace(/:.*$/,""),40):""),en:"",why:`${inf}, ${pr}: ${v}${sec.title?` (${sec.title})`:""}`,topic:sec.title||"From your guide"}); made++; }); });
    /* example sentences in Italian with a bold form: blank the form */
    sec.lines.forEach(l=>{ const raw=unBullet(l); const bm=raw.match(/\*\*([^*]{1,30})\*\*/); if(!bm) return;
      const s=clean(raw); if(s.length<12||s.length>160||!ITA_HINT.test(s)||(s.match(/\*\*/g)||[]).length>2||(s.match(EN_HINT)||[]).length>=2||/_{2,}|\s[—–]\s|·/.test(s)) return;
      const ans=clean(bm[1]); if(ans.split(" ").length>3||/[.:;]$/.test(ans)||raw.trim().replace(/^[-•*\s]+/,"").startsWith("**")&&/^[A-Z]/.test(ans)) return;
      const enM=raw.match(/\(([^()]*[a-z][^()]*)\)\s*\.?$/i); const q=clean(raw.replace(/\s*\([^()]*\)\s*\.?$/,"").replace(/\*\*[^*]{1,30}\*\*/,"___"));
      if((q.match(/___/g)||[]).length!==1||!ITA_HINT.test(q)) return;
      fill.push({q,a:[ans.toLowerCase()],cue:"",en:enM&&!ITA_HINT.test(enM[1])?enM[1]:"",why:sec.title?`From your study guide: ${sec.title}.`:"From your study guide.",topic:sec.title||"From your guide"}); });
  });
  /* vocab words used in the guide's own Italian sentences become fill-ins with the English as the cue */
  const sents=String(text).split(/\n|(?<=[.!?])\s+/).map(clean).filter(s=>s.length>=15&&s.length<=140&&ITA_HINT.test(s)&&!/[|·]|_{2,}|\s[—–]\s|\.\.\.|…/.test(s)&&(s.match(EN_HINT)||[]).length<2);
  vocab.forEach(v=>{ if(fill.length>=60) return; const bare=v.it[0].replace(ART,"").trim(); if(bare.length<4||v.p==="v") return;
    const s=sents.find(x=>new RegExp(`\\b${bare.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}\\b`,"i").test(x)&&!x.toLowerCase().startsWith(v.it[0].toLowerCase()));
    if(!s) return; const q=s.replace(new RegExp(`\\b${bare.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}\\b`,"i"),"___"); if(fill.some(f=>f.q===q)) return;
    fill.push({q,a:[bare.toLowerCase()],cue:v.en,en:"",why:`${v.it[0]} = ${v.en}`,topic:v.topic}); });
  return {vocab,fill};
}
window.SBGEN={sections,build,unitsFor,pick,italian,clean};
})();
/* Claude on/off. Off by default: everything above runs on this device with no permission prompt. */
(function(){
  let mem=null; const key="sb-ai";
  const SBAI={hooks:[],
    on(){ if(!window.claude) return false; if(mem!==null) return mem; try{ return localStorage.getItem(key)==="1"; }catch(e){ return false; } },
    async set(v){ mem=!!v; try{ v?localStorage.setItem(key,"1"):localStorage.removeItem(key); }catch(e){}
      for(const f of SBAI.hooks){ try{ await f(!!v); }catch(e){} }
      document.querySelectorAll(".gen-mode").forEach(el=>{ el.outerHTML=SBAI.html(); }); SBAI.wire(document); },
    html(){ if(!window.claude) return `<p class="sb-note gen-mode"><b>Written on this device:</b> instant and private. Your files never leave this computer.</p>`;
      return SBAI.on()
      ?`<p class="sb-note gen-mode"><b>Claude writes these</b> (best wording; the Claude app asks your permission the first time). <button type="button" class="linkb" data-ai="0">Write them on this device instead</button></p>`
      :`<p class="sb-note gen-mode"><b>Written on this device:</b> instant and private, no Claude and no permission prompts. <button type="button" class="linkb" data-ai="1">Use Claude instead</button></p>`; },
    wire(root){ (root||document).querySelectorAll("[data-ai]").forEach(b=>{ b.onclick=()=>SBAI.set(b.dataset.ai==="1"); }); } };
  window.SBAI=SBAI;
})();
