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
const isBullet=l=>/^\s*([-•*▪◦●–·]|\d{1,2}[.)]|[a-z][.)])\s+/.test(l);
const unBullet=l=>l.replace(/^\s*([-•*▪◦●–·]|\d{1,2}[.)]|[a-z][.)])\s+/,"").trim();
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
/* flashcard lists (a Quizlet or Anki export: "term<TAB>definition", or "term - definition" lines) become "Term: definition" */
const LIST=new Set();
function cardList(text){ LIST.clear();
  const ls=String(text||"").split("\n"); const body=ls.filter(l=>l.trim()&&!/^#/.test(l.trim()));
  const TAB=/^([^\t]{1,80})\t+([^\t].*)$/, DASH=/^\s*(?:[-*•]\s+)?([^\-–—=:]{1,60}?)\s+(?:-|–|—|=)\s+(.{3,})$/;
  const tabs=body.filter(l=>TAB.test(l)).length, dashes=body.filter(l=>DASH.test(l)&&!/[.?!]\s/.test(l.split(/\s[-–—=]\s/)[0])).length;
  const cap=t=>{ const v=t.trim().replace(/^[-*•]\s+/,"").replace(/^./,c=>c.toUpperCase()); LIST.add(v.toLowerCase()); return v; };
  if(tabs>=2&&tabs>=body.length*0.5) return ls.map(l=>{ const m=l.match(TAB); return m?`${cap(m[1])}: ${m[2].trim()}`:l; }).join("\n");
  /* CSV: term,definition (quoted fields allowed); a Term,Definition header row is dropped */
  const CSV=/^\s*(?:"([^"]{1,80})"|([^,"]{1,60})),\s*(?:"(.*)"|(.+))\s*$/;
  const csv=body.filter(l=>{ const m=l.match(CSV); return m&&(m[1]||m[2]).trim().split(/\s+/).length<=6; }).length;
  if(csv>=4&&csv>=body.length*0.8) return ls.filter(l=>!/^\s*"?(term|front|word|question)"?\s*,\s*"?(definition|back|meaning|answer)"?\s*$/i.test(l)).map(l=>{ const m=l.match(CSV); return m?`${cap(m[1]||m[2])}: ${(m[3]||m[4]).replace(/""/g,'"').trim()}`:l; }).join("\n");
  if(dashes>=3&&dashes>=body.length*0.6) return ls.map(l=>{ const m=l.match(DASH); return m?`${cap(m[1])}: ${m[2].trim()}`:l; }).join("\n");
  return text;
}
function sections(text){
  text=cardList(text);
  let raw=String(text||"").split("\n").map(l=>l.replace(/\s+$/,""));
  { const out=[]; for(const l of raw){ const p=out[out.length-1];
      if(p&&l.trim()&&/^\s*[a-z)(]/.test(l)&&!/^\s*[a-z][.)]\s/.test(l)&&p.trim().length>=25&&!/[.:;!?}\]"”]$|^\s*(#|\|)/.test(p.trim())&&!CODE.test(p)&&!CODE.test(l)&&!/^\s*\/\//.test(l)) out[out.length-1]=/[a-z]-$/.test(p.trim())?p.trim()+l.trim():p+" "+l.trim(); else out.push(l); } raw=out; }
  { const out=[]; for(let i=0;i<raw.length;i++){ const l=raw[i], n=raw[i+1];
      if(/^(part|unit|module|chapter)\s+(one|two|three|four|five|six|seven|eight|nine|ten|[ivx]+|\d+)$/i.test(l.trim())&&n&&n.trim()&&n.trim().split(" ").length<=8&&!/^#|^\|/.test(n.trim())){ out.push("# "+n.trim()); i++; } else out.push(l); } raw=out; }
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
  out.forEach(x=>{ if(/\b(study guide|exam \d+|review sheet|study sheet|cheat sheet)\b/i.test(x.title)) x.title="General"; if(/complete sentences|lose credit|^(do now|warm[- ]up)$/i.test(x.title)){ const q=x.lines.map(l=>clean(unBullet(l)).match(/^what (?:is|are) (.{3,40}?)\?$/i)).find(Boolean); x.title=q?q[1].charAt(0).toUpperCase()+q[1].slice(1):"Warm-up"; } });
  for(let i=out.length-1;i>0;i--){ if(/^(examples?|example below|practice|solution|answers?|notes?|traps|tips?)$/i.test(out[i].title)){ out[i-1].lines=out[i-1].lines.concat(out[i].lines); out.splice(i,1); } }
  for(let i=out.length-1;i>0;i--){ const j=out.findIndex(x=>x.title&&x.title.toLowerCase()===out[i].title.toLowerCase()); if(j>-1&&j<i){ out[j].lines=out[j].lines.concat(out[i].lines); out.splice(i,1); } }
  { const ak=out.findIndex((x,i)=>i>0&&/^(answer key|answers|solutions|key)\b/i.test(x.title)); if(ak>0) out.splice(ak); }
  for(let i=out.length-1;i>0;i--){ if(/^(self[- ]?test|practice( exam| test| questions| problems)?|part [A-H]\b|quiz|exercises?|esercizi|check yourself|try it|short writing)/i.test(out[i].title)){ out[i-1].lines=out[i-1].lines.concat(out[i].lines); out.splice(i,1); } }
  /* a section titled only "Example(s)" belongs to the one before it */
  for(let i=out.length-1;i>0;i--){ if(/^(examples?|practice|solution|answers?|notes?|traps|tips?)$/i.test(out[i].title)){ out[i-1].lines=out[i-1].lines.concat(out[i].lines); out.splice(i,1); } }
  /* a guide title with nothing under it, and admin-only sections, carry no questions */
  return out.filter(s=>s.lines.length&&!(s.lines.every(l=>ADMIN.test(l)))&&!(s.title&&(ADMIN.test(s.title)||/exit ticket|^(do now|warm[- ]up|agenda|objectives|learning objectives)$|questions?\s*\(\d+\s*points?\)|^exam (notes|info|format|details)|^(how to study|about this guide)/i.test(s.title))));
}

/* ---------- 2. facts in a section ---------- */
const BADTERM=/^(true or false|true\/false|t\/f|compare|contrast|explain|describe|define|discuss|identify|list|note|notes|example|examples|worked example|e\.g|i\.e|tip|tips|hint|answer|answers|correct answer|question|questions|why|how|what|step \d+|steps?|warning|important|remember|key|key idea|see|source|ex|vs|total|date|time|name|covers|result|results|speaker notes|experiment|summary|overview|goal|goals|purpose|format|definition|meaning|rule|rules|trap|traps|watch out|careful|common mistake|mistake|practice|solution|check|answer key|self-test|review|recap|also|instead|today|why it matters|advantages?|disadvantages?|pros|cons|benefits?|drawbacks?|shows|back|front|person|people|rispondi|vocabulary|imperative|the structure|the tricky part|the big idea|a note on notation|potential .*|once .*|add|never|always|use|avoid|don't|do not|everyone else)$/i;
const BADSTART=/^(once|after|before|while|as|since|until|unless|although|whether|now|first|next|finally|ex\.?|e\.g|\W*\d+%|these|this|that|those|it|its|they|there|here|for|in|on|at|by|with|from|if|when|because|so|but|and|or|then|also|note|a useful|one|each|every|all|some|most|many|both|only|why|how|what|which|who)\b/i;
const BADSTART_LOOSE=/^(these|this|that|those|it|its|they|there|here|ex\.?|e\.g|note|also|one|each|every|some|most|many|both|why|how|what|which|who|when|if|because|so|but|and|or|then|first|next|finally|now)\b/i;
const BADPHRASE=/^(for example|for instance|in addition|in other words|in short|in general|as a result|on the other hand|at the end|in this case|by contrast|in contrast)$/i;
function termOK(t,bold,loose){ t=clean(t).replace(/^[-–—•·*:\s\d.)]+/,""); if(BADPHRASE.test(t)) return false;
  if(loose&&t.split(" ").length<=3&&!BADSTART_LOOSE.test(t)) bold=true; if(/[~<>≤≥σμ²√∑±"“”]/.test(t)) return false; if(t.length<2||t.length>60) return false; if(BADSTART_LOOSE.test(t)||(!(loose&&t.split(" ").length<=3)&&BADSTART.test(t))||/['’]s\s|['’]$/.test(t)) return false;
  if(!/^[A-Za-zÀ-ÿ0-9"“'(]/.test(t)||/[→?=]/.test(t)) return false;
  if(!bold&&t.split(" ").length>4&&t.split(" ").filter(w=>/^[A-ZÀ-Ý]/.test(w)).length<t.split(" ").length*0.6) return false; const w=t.split(" "); if(w.length>7) return false; if(BADTERM.test(t)) return false; if(/^\d+([.,]\d+)?$/.test(t)) return false; if(CODE.test(t)) return false; if(/[.!?]$/.test(t)) return false; return true; }
function defOf(line){
  const l=unBullet(line).replace(/^\*\*(.+?)[.:]?\*\*\s*/,"**$1** ");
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

/* ---------- 3. items: written the way a tutor (or Claude) would write them ----------
   Direct questions with short exact answers, wrong options from the same family, problems with fresh numbers
   built from the guide's own formulas, and a reason on every item. */
const hN=s=>parseInt(hashS(String(s)),36)%233280||7;
const ACR=t=>/^[A-Z0-9&]{2,6}s?$/.test(t);
const PUA=/[\ue000-\uf8ff]|\s{3,}|✗|✓/;
const lcFirst=t=>{ t=clean(t); const w=t.split(" "); if(w.length>1&&/^[A-Z][a-z]+['’]?s?$/.test(w[0])&&/^[A-Z][a-z]+['’]?s?'?$/.test(w[1])) return t;
  return w.map((x,i)=>{ const bare=x.replace(/[^\w&]/g,""); if(ACR(bare)||/^[A-Z][a-z]*[A-Z]/.test(bare)) return x; return i===0&&/^[A-Z][a-z]/.test(x)||/^[A-Z][a-z]+$/.test(x)&&i>0&&w.length<=6?x.charAt(0).toLowerCase()+x.slice(1):x; }).join(" "); };
const ucFirst=t=>t?t.charAt(0).toUpperCase()+t.slice(1):t;
const lastW=t=>clean(t).replace(/\s*\([^)]*\)/g,"").split(" ").pop();
const isPlural=t=>{ const l=lastW(t).toLowerCase(); return /[^s]s$|ies$/.test(l)&&!/(ss|us|is|sis|ics|ness)$/.test(l)&&!ACR(lastW(t)); };
const MASS=/(ity|ance|ence|ism|tion|sion|ment|ness|ing|ship|dom|cy|ics|ure|age)$|^(income|revenue|research|information|evidence|data|equipment|inventory|capital|money|cash|depreciation|interest|knowledge|behavior|behaviour|pressure|influence|obedience|conformity|compliance|congruence|deindividuation|overhead|labor|labour|equity|debt|profit|demand|supply|energy|work|heat|mass|power|time|space|software|hardware|feedback|motivation|memory|learning|attention|perception|culture|language|grammar|vocabulary|syntax)$/i;
const aOf=t=>{ t=clean(t); const l=lastW(t); if(isPlural(t)||ACR(t.split(" ")[0])||MASS.test(l)&&t.split(" ").length<=3) return ""; return /^[aeiou]/i.test(t)&&!/^(uni|use|eu|one|usu)/i.test(t)?"an ":"a "; };
const sing=w=>w.replace(/ies$/,"y").replace(/([^s])s$/,"$1");
const headOf=t=>{ const w=clean(t).replace(/\s*\([^)]*\)/g,"").toLowerCase().split(" "); const h=w[w.length-1]; return w.length>1||h.length>3?sing(h):null; };
const endDot=s=>{ s=clean(s); return /[.!?)"”]$/.test(s)?s:s+"."; };
const noDot=s=>clean(s).replace(/[.;:,]+$/,"");
const reEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const NUMW=["zero","one","two","three","four","five","six","seven","eight","nine","ten"];
/* the first sentence, or a clause short enough to be an answer; the rest becomes the explanation */
function concise(def,max){ max=max||110; def=clean(def).replace(/^[:–—=-]\s*/,"");
  const m=def.match(/^(.{12,}?[a-z0-9)%”"’])\.\s+(?=[A-Z(])/); let first=m?m[1]:noDot(def), rest=m?def.slice(m[0].length):"";
  if(first.length>max){ const c=first.match(new RegExp(`^(.{20,${max}}?)(?:;|\\s[—–]\\s|,\\s(?:which|so|because|and so|meaning)\\b)`)); if(c){ rest=clean(first.slice(c[1].length).replace(/^[;,—–\s]+/,"")+" "+rest); first=c[1]; } }
  return {a:noDot(first),rest:clean(rest)}; }
const VERBS="is|are|was|were|be|has|have|had|can|cannot|must|should|will|would|do|does|did|never|always|not|only|gets?|makes?|uses?|takes?|gives?|means?|refers?|involves?|includes?|measures?|controls?|describes?|shows?|happens?|occurs?|causes?|allows?|starts?|ends?|becomes?|changes?|keeps?|stays?|helps?|requires?|depends?|provides?|tells?|compares?|evaluates?|captures?|isolates?|looks?|applies|apply|reach(es)?|flex(es)?|enters?|motivates?|matters?|belongs?|appears?|follows?|drives?|exceeds?|falls?|rises?|lowers?|raises?|cancels?|washes|moves?|counts?|leaves?|stays?";
const hasVerb=s=>new RegExp(`\\b(${VERBS})\\b`,"i").test(s)||/\b[a-z]{3,}ed\b/i.test(s);
/* "the division's operating income exceeds …" is a statement, not a noun phrase */
const isClause=s=>new RegExp(`^(?:a|an|the|this|that|these|every|each|many|most|some|all|no)?\\s*(?:[\\w'’-]+\\s+){0,5}?(${VERBS.replace(/\|never\|always\|not\|only/,"")})\\b`,"i").test(clean(s))&&!/^(a|an|the)\s+(?:[\w-]+\s+){1,2}(that|which|who|whose|when|where|in which)\b/i.test(clean(s));
const isNP=s=>{ const c=clean(s); if(/^(a|an|the)\s/i.test(c)) return !isClause(c.replace(/^(a|an|the)\s+/i,"x ")); return /^[a-z]{3,}s\s+(that|which|who|whose|with|of|in|on|from|living|found|used|made)\b/i.test(c)&&!/^(is|was|has|does|this|thus|always|perhaps|its|his|yes|less|unless)\s/i.test(c); };
const isPart=s=>/^([a-z]+ly\s+)?[a-z]+(ed|en)\b|^based\b|^(changing|using|taking|making|getting|being|having|paying|buying|selling|comparing|measuring|giving|keeping|holding)\b/i.test(clean(s));

/* ---- a tiny calculator for formulas (no eval) ---- */
function calc(s,vals){ const t=[]; let i=0;
  while(i<s.length){ const c=s[i];
    if(/\s/.test(c)){ i++; continue; }
    if(/[0-9.]/.test(c)){ let j=i; while(j<s.length&&/[0-9.,]/.test(s[j])) j++; t.push({n:parseFloat(s.slice(i,j).replace(/,/g,""))}); i=j; continue; }
    if(c==="@"){ let j=i+1; while(j<s.length&&/\d/.test(s[j])) j++; t.push({n:vals[+s.slice(i+1,j)]}); i=j; continue; }
    if("+-−–*×·/÷^()|√²".includes(c)){ t.push({o:c==="−"||c==="–"?"-":c==="×"||c==="·"?"*":c==="÷"?"/":c}); i++; continue; }
    return NaN; }
  let p=0; const peek=()=>t[p], eat=o=>{ if(t[p]&&t[p].o===o){ p++; return true; } return false; };
  function prim(){ const x=t[p]; if(!x) throw 0; if("n" in x){ p++; return x.n; } if(eat("(")){ const v=expr(); if(!eat(")")) throw 0; return v; } if(eat("|")){ const v=expr(); if(!eat("|")) throw 0; return Math.abs(v); } throw 0; }
  function un(){ if(eat("-")) return -un(); if(eat("√")){ let v=un(); while(peek()&&("n" in peek()||peek().o==="(")) v*=un(); return Math.sqrt(v); } return post(); }
  function post(){ let v=prim(); for(;;){ if(eat("²")) v=v*v; else if(eat("^")) v=Math.pow(v,un()); else break; } return v; }
  function term(){ let v=un(); for(;;){ if(eat("*")) v*=un(); else if(eat("/")) v/=un(); else if(peek()&&("n" in peek()||peek().o==="("||peek().o==="√")) v*=un(); else break; } return v; }
  function expr(){ let v=term(); for(;;){ if(eat("+")) v+=term(); else if(eat("-")) v-=term(); else break; } return v; }
  try{ const v=expr(); return p===t.length?v:NaN; }catch(e){ return NaN; } }
/* split a right-hand side into named quantities and operators */
function parseRHS(rhs){
  let s=clean(rhs).replace(/\s+x\s+/g," × ").replace(/\bmultiplied by\b/gi,"×").replace(/\bdivided by\b/gi,"÷").replace(/\btimes\b/gi,"×").replace(/\bplus\b/gi,"+").replace(/\bminus\b/gi,"−").replace(/\s+-\s+/g," − ");
  s=s.replace(/\s*\((?:[a-z][a-z ,]{2,30})\)/g,"").replace(/([A-Za-z])\/([A-Za-z])/g,"$1\u2215$2");      /* "Revenue/spending variance" is one name */
  const parts=s.split(/([()×*·÷/+−^²√|])/).map(x=>x.trim()).filter(x=>x!=="");
  const vars=[], out=[];
  for(const x of parts){
    if(/^[()×*·÷/+−^²√|]$/.test(x)){ out.push(x); continue; }
    if(/^\d+([.,]\d+)?$/.test(x)){ out.push(x); continue; }
    let v=x.replace(/^(the|a|an)\s+/i,"").replace(/[.;,]+$/,"").replace(/\u2215/g,"/").trim(); if(!v) continue;
    if(/^[a-zμσλβπθ]{2,3}$/.test(v)&&!/^(of|by|per|and|in|or)$/.test(v)){ for(const ch of v){ let k=vars.indexOf(ch); if(k<0){ k=vars.length; vars.push(ch); } out.push("@"+k); } continue; }
    if(v.split(" ").length>6||!/[A-Za-zμσλβπθ]/.test(v)||/[=<>≤≥?~α→]|\d[a-zμσ]|[a-z]\d/i.test(v)) return null;
    let k=vars.indexOf(v); if(k<0){ k=vars.length; vars.push(v); } out.push("@"+k);
  }
  if(!vars.length||out.length<3) return null;
  return {vars,expr:out.join(" ")}; }
/* plausible values by what a quantity is called */
function kindOf(name){ const n=" "+name.toLowerCase().replace(/[^a-z0-9μσ₀̄%$ ]/g," ")+" ";
  if(/ (rate of return|hurdle|target rate|required rate|interest rate|annual rate|growth rate|tax rate|discount rate)| % |percent| margin /.test(n)&&!/ (segment|contribution|gross) margin /.test(n)) return "pct";
  if(/ (turnover|ratio|factor|multiplier) /.test(n)) return "ratio";
  if(/ (per unit|per hour|per yard|per pound|per bag|per item|of input) /.test(n)&&/ (quantity|hours|yards|pounds|amount) /.test(n)||/ (hours|yards|pounds|minutes) per /.test(n)) return "small";
  if(/^ p $|probability|proportion/.test(n)) return "prob";
  if(/ (price|wage|rate per|cost per|sales price|unit cost|hourly rate|ap|sp|sr|ar) |^ (rate) $/.test(n)) return "money";
  if(/ (unit sales|units|production|quantity|hours|kcal|calories|energy|inventory|yards|pounds|bags|items|atq|stq|aq|sq|ah|sh|count|output|sales volume|sold|produced|needs|needed|customers|students|people) /.test(n)) return "qty";
  if(/ (income|sales|revenue|assets|investment|costs?|expenses?|budget|cash|profit|earnings|payable|receivable|capital|equity|debt|principal|amount|balance|purchases|cogs|payments?|collections?|interest|dividends?|variance|overhead|labor) /.test(n)) return "big";
  if(/^ n $/.test(n)) return "n"; if(/^ (μ|μ₀|mu|mean) $/.test(n)) return "mu"; if(/^ (σ|sigma|sd|s) $/.test(n)) return "sd"; if(/^ (x|x̄) $/.test(n)) return "x"; if(/^ z $/.test(n)) return "z";
  return "plain"; }
function pickVals(vars,seed,sample){ let x=seed||11; const r=()=>{ x=(x*9301+49297)%233280; return x/233280; };
  const kinds=vars.map(kindOf); const v=[]; let mu=50, sd=10;
  if(sample&&sample.every(s=>s>0)){ sample.forEach((s,i)=>{ const f=0.7+r()*0.6, mag=Math.pow(10,Math.max(0,Math.floor(Math.log10(s))-1)); v[i]=s<20?Math.round(s*f*4)/4||s:Math.round(s*f/mag)*mag||s; kinds[i]=kinds[i]==="plain"?"qty":kinds[i]; }); return {v,kinds}; }
  kinds.forEach((k,i)=>{ if(k==="mu"){ mu=10*Math.round(2+r()*8); v[i]=mu; } if(k==="sd"){ sd=Math.round(2+r()*12); v[i]=sd; } });
  kinds.forEach((k,i)=>{ if(v[i]!==undefined) return;
    v[i]= k==="pct"?Math.round(5+r()*20):k==="prob"?Math.round((0.1+r()*0.8)*20)/20:k==="money"?Math.round((2+r()*40)*4)/4:k==="big"?1000*Math.round(40+r()*800):k==="qty"?10*Math.round(20+r()*800):k==="n"?Math.round(20+r()*80)
      :k==="x"?Math.round(mu+(r()*4-2)*sd):k==="z"?Math.round((0.5+r()*2)*100)/100:k==="ratio"?Math.round((1+r()*2)*100)/100:k==="small"?Math.round((0.5+r()*4)*4)/4:Math.round(2+r()*40); });
  /* keep related amounts in proportion: income is a slice of assets or sales; actual vs standard prices are close */
  const idx=re=>vars.findIndex(nm=>re.test(nm));
  const inc=idx(/income|profit|earnings|margin \$/i), base=idx(/assets|investment|capital/i), sal=idx(/^(sales|revenue)$/i);
  if(inc>=0&&base>=0&&kinds[inc]==="big"&&kinds[base]==="big") v[inc]=1000*Math.round(v[base]*(0.08+r()*0.22)/1000);
  if(sal>=0&&base>=0) v[sal]=1000*Math.round(v[base]*(0.8+r()*1.2)/1000);
  if(inc>=0&&sal>=0&&base<0) v[inc]=1000*Math.round(v[sal]*(0.05+r()*0.2)/1000);
  const pi=kinds.map((k,i)=>k==="money"?i:-1).filter(i=>i>=0); if(pi.length===2){ v[pi[1]]=Math.round((v[pi[0]]*(0.85+r()*0.3))*4)/4; if(v[pi[1]]===v[pi[0]]) v[pi[1]]+=0.25; }
  const qi=kinds.map((k,i)=>k==="qty"?i:-1).filter(i=>i>=0); if(qi.length===2&&/actual|standard|budget/i.test(vars.join(" "))){ v[qi[1]]=10*Math.round(v[qi[0]]*(0.85+r()*0.3)/10); if(v[qi[1]]===v[qi[0]]) v[qi[1]]+=10; }
  return {v,kinds}; }
const fmtN=(n,k)=>{ if(k==="pct") return n+"%"; if(k==="money") return "$"+n.toFixed(2).replace(/\.00$/,""); if(k==="big") return "$"+Math.round(n).toLocaleString("en-US"); if(k==="prob"||k==="z"||k==="ratio"||k==="small") return String(n); return Math.abs(n)>=1000?Math.round(n).toLocaleString("en-US"):String(Math.round(n*100)/100); };
/* a practice problem from a formula, with fresh numbers */
function problem(name,rhs,seed,opt){ opt=opt||{};
  const P=parseRHS(rhs); if(!P||P.vars.length<1||P.vars.length===1&&!/(^|\s)\d/.test(P.expr)||P.vars.length>5) return null;
  if(P.vars.some(v=>/^(it|this|that|they|them|which|what|value|values|number|amount)$/i.test(v))) return null;
  for(let tries=0;tries<10;tries++){
    const {v,kinds}=pickVals(P.vars,seed+tries*977,opt.sample);
    const use=v.map((x,i)=>kinds[i]==="pct"?x/100:x);
    let res=calc(P.expr,use); if(!isFinite(res)||isNaN(res)) continue;
    if(/variance/i.test(name)) res=Math.abs(res);
    if(res<0) continue; if(res!==0&&Math.abs(res)<0.1&&!kinds.includes("prob")&&!/rate|ratio|probability|proportion|share|percent|%/i.test(name)) continue;
    const pctOut=/\b(roi|return on|rate|margin|percent|%|yield)\b/i.test(name)&&res<5&&!/residual|income|\$/i.test(name);
    if(pctOut&&(res>0.6||res<0.01)) continue;
    const money=!pctOut&&(kinds.includes("big")||kinds.includes("money")&&/cost|price|variance|income|revenue|sales|budget|\$|interest|payment|wage|labor|overhead|purchases|amount/i.test(name));
    const val=pctOut?Math.round(res*10000)/100:Math.round(res*100)/100;
    const sym=P.vars.every(x=>x.length<=3&&!/^[A-Z]{2,3}$/.test(x));
    const givens=P.vars.map((x,i)=>sym?`${x} = ${fmtN(v[i],kinds[i])}`:`${ACR(x.split(" ")[0])?x:lcFirst(x)} ${isPlural(x)&&!/sales$/i.test(x)?"are":"is"} ${fmtN(v[i],kinds[i])}`);
    const list=givens.length>1?givens.slice(0,-1).join(", ")+" and "+givens[givens.length-1]:givens[0];
    const nm=ACR(name.split(" ")[0])?name:lcFirst(name);
    const p=sym?`Given ${list}, find ${ACR(name)||/^[A-Z][a-z]+ [a-z]/.test(name)===false?name:lcFirst(name)}.`:`${ucFirst(list)}. What ${isPlural(name)&&!/sales$/i.test(name)?"are":"is"} ${nm}?`;
    const sub=P.expr.replace(/@(\d+)/g,(m,k)=>fmtN(v[+k],kinds[+k])).replace(/\s*\*\s*/g," × ").replace(/\s*\/\s*/g," ÷ ").replace(/\s+-\s+/g," − ").replace(/\(\s+/g,"(").replace(/\s+\)/g,")");
    const shown=pctOut?`${val}%`:money?"$"+val.toLocaleString("en-US"):Math.abs(val)>=1000?val.toLocaleString("en-US"):String(val);
    return {k:"num",p,num:val,tol:Number.isInteger(val)&&!pctOut&&!money&&kinds.every(k=>k!=="pct"&&k!=="money"&&k!=="big")?0.5:Math.max(0.01,Math.abs(val)*0.005),unit:pctOut?"%":money?"$":"",why:`${ucFirst(nm)} = ${clean(rhs)} = ${sub} = ${shown}.`};
  }
  return null; }

/* ---- formulas a guide writes in words or symbols ---- */
function wordFormula(line,next){ let l=clean(unBullet(line)).replace(/\*\*/g,"").replace(/^\d+\s+(?=[A-Z])/,""); if(l.length>170||/\t/.test(line)||PUA.test(l)) return null;
  if(/\d[\d,.]*\s*[×x÷]\s*\$?\d/.test(l)) return null;                                     /* a worked instance, not the rule */
  const nx=clean(next||""); if(nx&&nx.length<=12&&!/[a-z]{3,}/i.test(nx)&&/[A-Za-zμσ√]/.test(nx)) return null;   /* a fraction whose denominator is on the next line */
  let m;
  if((m=l.match(/^(?:([A-Za-z][^=:]{0,40}?):\s*)?([^=]{1,60}?)\s*=\s*([^=]{2,140}?)$/))){
    let lhs=m[2].trim(), rhs=m[3].trim().split(/\s+\.\s+|\.\s+(?=[A-Z])|\s+→/)[0].replace(/[.,;]\s*$/,"");
    if(/[a-z]{4,}\s+[a-z]{4,}\s+[a-z]{4,}\s+[a-z]{4,}/i.test(rhs)&&!/[×÷+−*/]/.test(rhs)) return null;
    if(!/[×÷+−*/√²^]|\s-\s/.test(rhs)) return null;
    if(/^(ex\b|e\.g|example|step|where|if|for)/i.test(lhs)||/[$]\s?\d|[~α]/.test(rhs)||/\(/.test(lhs)&&/^[A-Za-zΦ]\(/.test(lhs)) return null;
    if(/(^|[^a-z√])[fghPΦEN]\s*\(/.test(rhs)) return null;                                      /* f(μ + x) is a function, not a product */
    if(lhs.split(" ").length>6) return null;
    const label=m[1]&&!/standardize|test statistic|hypotheses|rule|note/i.test(m[1])?clean(m[1]):"";
    return {name:label||lhs,lhs,rhs}; }
  if((m=l.match(/^(?:The\s+)?([A-Za-z][a-z ]{2,50}?)\s+(?:is|equals|is computed as|is calculated as)\s+((?:the\s+)?[a-z][a-z ]{2,40}(?:\s*[×÷+−]\s*(?:the\s+)?[a-z][a-z ]{2,40}){1,3})[.;]?(?:\s|$)/i))) return {name:m[1],lhs:m[1],rhs:m[2]};
  if((m=l.match(/^([A-Za-z][^.,]{2,60}?)\s+(multiplied by|divided by|plus|minus|times)\s+([^.,]{3,60}?)\s+(?:gives|equals)\s+([^.,]{3,50}?)\.?$/i))) return {name:m[4],lhs:m[4],rhs:`${m[1]} ${m[2]} ${m[3]}`};
  return null; }
/* a worked table whose rows start with + − × = is a formula: "= Budgeted production" = sales + desired ending − beginning */
function tableFormulas(tb){ const rows=tb.rows.map(r=>({op:(clean(r[0]).match(/^([+−\-×x÷=])\s+/)||[])[1],name:clean(r[0]).replace(/^[+−\-×x÷=]\s+/,"").replace(/\s*\((bags|yards|units|\$|dollars)\)\s*$/i,""),v:r.slice(1).map(c=>parseFloat(String(c).replace(/[$,]/g,""))).filter(x=>!isNaN(x))}));
  if(rows.filter(r=>r.op&&r.op!=="=").length<1||!rows.some(r=>r.op==="=")) return [];
  let parts=[], best=null;
  rows.forEach((r,i)=>{ if(!r.op){ parts=[r]; return; } if(r.op==="="){ const prev=rows[i-1]; if(prev&&prev.op==="=") return; if(parts.length>=2) best={name:r.name,parts:parts.slice()}; return; } if(parts.length) parts.push(r); });
  if(!best) return [];
  return [{name:best.name,rhs:best.parts.map((p,i)=>(i?` ${p.op==="x"?"×":p.op==="-"?"−":p.op} `:"")+p.name).join(""),sample:best.parts.map(p=>p.v[0])}]; }

/* ---- sentences that carry a reason, a rule, or what something does ---- */
const IMPER=/^(read|note|remember|treat|use|count|ask|convert|compare|say|work|build|identify|look|see|check|make|take|keep|think|try|watch|find|put|write|do|don't|never|always)\b/i;
function invert(c){ let k;
  if((k=c.match(/^(.+?)\s+(is|are|was|were|can|cannot|can't|must|should|will|won't|does|do|did|has|have)\s+(not\s+)?(.+)$/i))&&k[1].split(" ").length<=7&&!/,/.test(k[1])) return `${k[2].toLowerCase()} ${lcFirst(k[1])} ${k[3]||""}${k[4]}`;
  if((k=c.match(/^(.+?)\s+([a-z]+?)(ies|es|s)\s+(.+)$/))&&k[1].split(" ").length<=6&&!/,/.test(k[1])&&!/(ss|us|is)$/.test(k[2]+k[3])&&!/^(this|its|has|was|is|as|us)$/.test(k[2]+k[3])){ const base=k[3]==="ies"?k[2]+"y":k[3]==="es"&&/(sh|ch|x|o|ss)$/.test(k[2])?k[2]:k[2]+(k[3]==="es"?"e":""); return `does ${lcFirst(k[1])} ${base} ${k[4]}`; }
  return null; }
function whyQ(s){ s=clean(s); if(PUA.test(s)) return null; let m=s.match(/^(.{8,120}?),?\s+because\s+(.{8,170}?)[.]?$/i); if(!m) return null;
  let c=m[1].replace(/^(but|so|and|this is|that is)\s+/i,""), r=m[2], sub="";
  const sm=c.match(/^((?:when|if|once|after|before|unless|whenever)\b[^,]{3,90}),\s*(.+)$/i); if(sm){ sub=" "+sm[1].charAt(0).toLowerCase()+sm[1].slice(1); c=sm[2]; }
  if(/^(it|this|that|they|these|those|which|here|there|where|what|how|who|because|since|as)\b/i.test(c)||IMPER.test(c)||c.split(" ").length<3||/[,;]|\bso\b/.test(c)) return null;
  const inv=invert(c); if(!inv) return null;
  const q=`Why ${inv}${sub}?`.replace(/\s+/g," "); if(q.length>170||/\b(and|or|the|a|of|to)\?$/.test(q)) return null;
  return {p:q,a:ucFirst(r.replace(/^that\s+/i,"")),why:endDot(s)}; }
/* "The master budget variance compares actual results to the original static budget." → What does … compare? */
const SVO=/^(?:The\s+|A\s+|An\s+)?([A-Za-z][\w'’/-]*(?:\s[\w'’/-]+){0,4}?)\s+(compares|measures|uses|isolates|captures|evaluates|determines|tells|shows|asks|projects|pulls|separates|summari[sz]es|records|reports|tracks|estimates|predicts|explains|describes|controls|depends on|focuses on|consists of|is made up of)\s+(.{8,140}?)\.?$/;
function whatQ(s){ s=clean(s); if(PUA.test(s)||/\$\d|\d{2,}/.test(s)) return null; const m=s.match(SVO); if(!m) return null;
  const subj=m[1]; if(/^(it|this|that|they|these|those|which|everything|nothing|each|every|one|he|she|we|you|i|if|when|while|although|because|as|unless|once|since)$/i.test(subj.split(" ")[0])||/\b(chapter|section|guide|lecture|slide|example)\b/i.test(subj)||IMPER.test(subj)||/^[A-Z][a-z]+ [A-Z]/.test(subj)&&!/^The/.test(s)) return null;
  const verb=m[2].replace(/ies$/,"y").replace(/([^s])es$/,(x,a)=>/(sh|ch|x|ss)$/.test(m[2].slice(0,-2))?a:a+"e").replace(/([^s])s(\s|$)/,"$1$2").replace(/zes$/,"ze").replace(/ses$/,"se");
  const vb=/^(is made up of)$/.test(m[2])?"is made up of":/^(depends on|focuses on|consists of)$/.test(m[2])?m[2].replace(/s on| of/,x=>x.replace(/^s/,"")):verb;
  const q=/^is made/.test(vb)?`What is ${lcFirst(subj)} made up of?`:`What does ${/^The /.test(s)?"the ":""}${lcFirst(subj)} ${vb.replace(/ (on|of)$/,"")}${/ (on|of)$/.test(vb)?" "+vb.split(" ").pop():""}?`;
  let obj=m[3], q2=q; const io=obj.match(/^((?:a|the)\s+)?(managers?|you|us|readers?|investors?|users?|decision[- ]makers?)\s+(?:that\s+)?/i);
  if(io&&/^(tells|shows)$/.test(m[2])){ obj=obj.slice(io[0].length); q2=q.replace(/\?$/,` ${io[0].trim().replace(/\s+that$/i,"")}?`); }
  return {p:q2.replace(/\s+/g," "),a:ucFirst(noDot(obj)),why:endDot(s)}; }
const SAFE=[["high","low"],["cold","warm"],["producers","consumers"],["deep","shallow"],["inside","outside"],["higher","lower"],["increase","decrease"],["increases","decreases"],["larger","smaller"],["positive","negative"],["minimum","maximum"],["rises","falls"],["wider","narrower"],["harder","easier"],["faster","slower"]];
const SWAP=[["high","low"],["cold","warm"],["producers","consumers"],["deep","shallow"],["inside","outside"],["harder","easier"],["sold","produced"],["forward","backward"],["purchased","used"],["variable","fixed"],["favorable","unfavorable"],["higher","lower"],["increase","decrease"],["increases","decreases"],["more","fewer"],["before","after"],["left","right"],["never","always"],["positive","negative"],["income statement","cash budget"],["pre-test","post-test"],["percentage","dollar amount"],["actual","budgeted"],["revenue","expense"],["wider","narrower"],["larger","smaller"],["one-sided","two-sided"],["public","private"],["minimum","maximum"],["floor","ceiling"],["buying","selling"],["buyer","seller"],["debit","credit"],["assets","liabilities"],["input","output"],["first","last"],["above","below"],["rises","falls"],["direct","indirect"],["independent","dependent"],["population","sample"]];
function falsify(s,safe){ const L=safe?SAFE:SWAP; for(const [a,b] of L){ if(SAFE.some(p=>p[0]===a&&p[1]===b)){ const ra=new RegExp(`\\b${a}\\b`,"gi"), rb=new RegExp(`\\b${b}\\b`,"gi"); const na=(s.match(ra)||[]).length, nb=(s.match(rb)||[]).length; if(na===1&&nb===1){ const f=s.replace(ra,"\u0001").replace(rb,m=>m[0]===m[0].toUpperCase()?ucFirst(a):a).replace(/\u0001/,m=>b); return {f,from:a,to:b}; } } for(const [x,y] of [[a,b],[b,a]]){ const re=new RegExp(`\\b${x}\\b`,"i"); if(re.test(s)&&!new RegExp(`\\b${y}\\b`,"i").test(s)) return {f:s.replace(re,m=>m[0]===m[0].toUpperCase()?ucFirst(y):y),from:x,to:y}; } } return null; }
const LANG=t=>/#include|std::|cout|cin\s*>>|int main/.test(t)?"C++":/\bdef \w+\(|print\(|import \w+/.test(t)?"Python":/public static|System\.out/.test(t)?"Java":/console\.log|function \w+\(|=>/.test(t)?"JavaScript":"code";

function build(text,opt){
  opt=opt||{};
  const secs=sections(text); const items=[], seen=new Set(), topics=[];
  const lang=LANG(text);
  const add=(it,sec)=>{ const k=clean(it.p).toLowerCase(); const ak=it.k==="card"&&Array.isArray(it.acc)&&it.acc.length>1?"acc:"+it.acc.map(x=>String(x).toLowerCase()).sort().join("|"):null; if(ak){ if(seen.has(ak)) return false; seen.add(ak); } if(!it.p||seen.has(k)||PUA.test(it.p)||PUA.test(String(it.a||""))) return false;
    if(it.k==="mc"){ const o=(it.opts||[]).map(x=>clean(String(x))); if(o.length<2||o.some(x=>!x)||new Set(o.map(x=>x.toLowerCase())).size<o.length||!(it.ans>=0)) return false; it.opts=o; }
    seen.add(k); it.topic=sec.title||opt.fallbackTopic||"From your guide"; if(!it.why) it.why=sec.title?`See “${sec.title}” in your guide.`:"From your guide."; it.offline=true; items.push(it); return true; };
  const mcMode=/multiple choice|true\/false|\bmc\b/i.test(text.slice(0,4000)+" "+(opt.prod||[]).join(" "));
  const allDefs=[];
  secs.forEach(sec=>{ sec.tf=[]; sec.cmp=[]; sec.defs=[]; sec.forms=[]; sec.qa=[]; sec.bul=[]; sec.prose=[]; sec.tables=[]; sec.bold=new Set(); sec.lists=[]; sec.code=[]; sec.rules=[]; sec.pcts=[]; sec.pros=[];
    let tbl=null, list=null, lastDef=null;
    sec.lines.forEach((l,i)=>{
      const raw=l; const t=clean(unBullet(l)); const nx=sec.lines[i+1];
      { const tfm=t.match(/^(?:true or false|true\/false|t\/f)\s*[:.?-]\s*(.{10,200}?)[.?]?\s*(?:\(\s*(true|false)\b\s*[—–:,.-]*\s*([^)]*)\))?\s*$/i);
        if(tfm){ sec.tf.push({s:noDot(tfm[1]),ans:tfm[2]?tfm[2].toLowerCase()==="true":null,why:clean(tfm[3]||"")}); list=null; return; }
        const cmpm=t.match(/^(?:compare|contrast)\s*:\s*(.+)$/i);
        if(cmpm){ const ps=cmpm[1].split(/\s*;\s*|\.\s+(?=[A-Z])/).map(x=>clean(x).match(/^(?:an?|the)?\s*([A-Za-z][\w -]{1,30}?)\s+(?:is|are)\s+(.{8,160}?)\.?$/i)).filter(Boolean);
          if(ps.length>=2){ const ds=ps.map(m=>({term:ucFirst(clean(m[1])),def:/^where\b/i.test(m[2])?"a place "+clean(m[2]):clean(m[2]),sec,soft:true})); ds.forEach(d=>{ sec.defs.push(d); allDefs.push(d); }); sec.cmp.push(ds); list=null; return; } } }
      if(isTable(l)){ const c=cells(l); if(!tbl){ tbl={head:c,rows:[]}; sec.tables.push(tbl); } else tbl.rows.push(c); return; } tbl=null;
      if(CODE.test(l)||/^\s*(int|void|double|float|char|bool|string|auto)\s+\*?\w+.*[;{)]\s*(\/\/.*)?$/.test(l)){ sec.code.push(l); list=null; return; }
      if(ADMIN.test(l)) return;
      if(sec._skip===i) return;
      /* "to change one's attitudes …" followed by "1. Conformity-": a definition written upside down (slides) */
      if(/^[a-z]/.test(t)&&t.split(" ").length>=5&&t.split(" ").length<=24&&!/[.?]$/.test(t)&&nx){ const tm=clean(unBullet(nx)).replace(/[-–—:]+$/,"").replace(/^\d+[.)]\s*/,""); if(tm.split(" ").length<=3&&/^[A-Z]/.test(tm)&&termOK(tm,true)){ const d={term:tm,def:t,sec,bold:true}; sec.defs.push(d); allDefs.push(d); sec._skip=i+1; return; } }
      /* bold lead sentence + explanation: a rule worth a true/false item */
      const bl=raw.match(/^\s*(?:[-•*–—·]\s*)?\*\*([^*]{12,160}?)\*\*\s*(.*)$/); if(bl&&/[.!]$/.test(clean(bl[1]))&&(hasVerb(bl[1])||IMPER.test(bl[1]))&&clean(bl[1]).replace(/\([^)]*\)/g,"").split(" ").length>=3&&!/^[A-Z][\w-]*( \([^)]*\))?( [a-z-]+){0,2}\.$/.test(clean(bl[1]))){ sec.rules.push({s:noDot(bl[1]),why:clean(bl[2])}); return; }
      (l.match(/\*\*([^*]{2,60})\*\*/g)||[]).forEach(b=>{ const tt=clean(b).replace(/[.:]$/,""); if(termOK(tt)) sec.bold.add(tt); });
      const pc=t.match(/^(advantages?|disadvantages?|pros|cons|benefits?|drawbacks?|limitations?)\s*:\s*(.{8,})$/i); if(pc){ sec.pros.push({kind:pc[1].toLowerCase(),text:noDot(pc[2]),about:lastDef?lastDef.term:sec.title}); return; }
      /* "4. Explain why …" in a numbered list of questions is a question too */
      if(sec.qa.length&&/^\s*\d+[.)]\s/.test(raw)&&/^(explain|describe|define|compare|contrast|list|name|identify|discuss|summari[sz]e|outline|state|give|calculate|find|compute|determine|show)\b/i.test(t)&&t.length>=15&&t.length<=220){ sec.qa.push({q:endDot(t),a:""}); list=null; return; }
      if(/\?$/.test(t)&&t.length>=12&&t.length<=220&&!/^["“'‘]/.test(t)){ const ans=nx&&!/\?\s*$/.test(clean(nx))&&!(/^\s*\d+[.)]\s/.test(nx)&&/^\s*\d+[.)]\s/.test(raw))&&!/^(explain|describe|define|compare|contrast|list|name|identify|discuss|summari[sz]e|outline|state|give|calculate|find|compute|determine|show)\b/i.test(clean(unBullet(nx)))&&!isTable(nx)&&!/^#/.test(nx)?clean(unBullet(nx).replace(/^(answer|a)\s*[:.)-]\s*/i,"")):""; const ok=ans&&!/^(answer|a)\s*[:.)-]?\s*$/i.test(ans)&&!/^(day \d+|place date here|.*exit ticket.*|keep it ethical\.?|if yes,? then.*)$/i.test(ans)&&ans.split(" ").length>=3&&!/^([A-Z][a-z]*\s?){1,4}$/.test(ans); sec.qa.push({q:t,a:ok?ans:""}); list=null; return; }
      const pm=t.match(/^(\d+(?:\.\d+)?%)\s+([a-z].{5,90})$/i); if(pm&&(pm[2].match(/[a-z]{3,}/gi)||[]).length>=2&&!/\d/.test(pm[2])){ sec.pcts.push({v:pm[1],what:noDot(pm[2])}); return; }
      const wf=wordFormula(l,nx); if(wf){ sec.forms.push(wf); list=null; return; }
      const d=defOf(l); if(d){ d.sec=sec; if(LIST.has(clean(d.term).toLowerCase())){ d.bold=true; d.list=true; } sec.defs.push(d); allDefs.push(d); lastDef=d; if(list&&isBullet(l)) list.items.push(t); return; }
      /* a short label followed by bullets is a list: "Advantages of decentralization", "- Three influential factors why …" */
      if(t.length<=80&&!/[.,;?]$/.test(t)&&t.split(" ").length<=10&&nx&&isBullet(nx)&&(!isBullet(l)||/^(two|three|four|five|six|\d)\s/i.test(t))){ list={title:noDot(t),items:[]}; sec.lists.push(list); return; }
      if(isBullet(l)&&t.length>=3&&t.length<=200){ sec.bul.push(t); if(list) list.items.push(t); return; }
      list=null;
      if(t.length>=30) sec.prose.push(t);
    });
    if(sec.bul.length>=2&&!sec.lists.length) sec.lists.push({title:sec.title,items:sec.bul.slice(),fromTitle:true});
  });
  /* families of terms: "Zero-based budget", "Continuous budget" … share "budget" */
  const fam={}; allDefs.forEach(d=>{ d.term=clean(d.term).replace(/[-–—:.]+$/,""); const alt=d.term.match(/\(([^)]{2,40})\)/); if(alt){ d.alt=clean(alt[1]); d.term=clean(d.term.replace(/\s*\([^)]*\)/,"")); }
    d.head=headOf(d.term); if(d.head) (fam[d.head]=fam[d.head]||[]).push(d); });
  const famOf=d=>{ let f=d.head?fam[d.head]||[]:[]; if(f.length<3){ const same=d.sec.defs.filter(x=>x!==d); if(same.length>=f.length) f=[d].concat(same); } return f.filter((x,i,a)=>a.findIndex(y=>y.term.toLowerCase()===x.term.toLowerCase())===i); };
  const label=d=>ACR(d.term)?d.term:lcFirst(d.term);
  const goodDef=d=>{ const c=concise(clean(d.def).replace(/\s*Examples?:\s*[^.]*\.?/i,"")).a; const nw=(c.match(/[A-Za-zÀ-ÿ]{3,}/g)||[]).length;
    if(nw<(d.bold?2:4)||clean(d.def).split(" ").length>90) return false;
    if(/\b(this|the) (chapter|section|guide|course|unit|lecture)\b|^(the )?(thread|heart|core|key|big idea)\b/i.test(c)) return false;
    if(!d.bold&&!(isNP(c)||isPart(c)||/^to\s/i.test(c)||hasVerb(c)&&!isClause(c))) return false;
    return true; };

  secs.forEach(sec=>{
    const before=items.length; const T=sec.title;
    if(T) topics.push({name:T,u:""});
    const defs=sec.defs.filter(goodDef);
    /* 1. definitions */
    defs.forEach((d,di)=>{
      if(d.bold&&(IMPER.test(d.term)||/^(?:(?:fast|quick|useful|memory|key|main|subject|simple|common)\s+)?(pattern|formula|groups?|opposites|test|rule|tip|trick|note|reminder|shortcut|check|idea)s?$/i.test(d.term))){
        const cc0=concise(clean(d.def)); if(T&&cc0.a.length<=160) add({k:"card",p:IMPER.test(d.term)?`${ucFirst(T).replace(/[?:]$/,"")}: how do you ${lcFirst(d.term).replace(/[.:]$/,"")}?`:`${ucFirst(T).replace(/[?:]$/,"")}: what ${/[^s]s$/.test(d.term)?"are":"is"} the ${lcFirst(d.term)}?`,a:ucFirst(cc0.a),why:cc0.rest?endDot(cc0.rest):endDot(cc0.a)},sec); return; }
      const exm=d.def.match(/\bExamples?:\s*([^.]{3,160})/i); const cc=concise(clean(d.def.replace(/\s*Examples?:\s*[^.]*\.?/i,"")));
      const nm=label(d), pl=isPlural(d.term); const np=isNP(cc.a), part=!np&&isPart(cc.a), inf=/^to\s/i.test(cc.a), clause=!np&&!part&&!inf;
      const f=(d.list?defs.filter(x=>x.list):famOf(d)).filter(x=>x!==d&&x.term.toLowerCase()!==d.term.toLowerCase()&&goodDef(x));
      const head=d.head&&d.head!==d.term.toLowerCase()&&f.filter(x=>x.head===d.head).length>=2?d.head:null;
      const ask=/^[a-z]+(able|ible|ous|ful)$/i.test(d.term)?`What does “${lcFirst(d.term)}” mean?`:`What ${pl?"are":"is"} ${d.list?"":aOf(nm)}${nm}?`;
      /* forward: what is it? (a statement about the term is turned around instead) */
      if(!clause||d.bold) add({k:"card",p:ACR(d.term)&&/^(measures|stands for)/i.test(d.def)?`What does ${d.term} measure?`:ask,a:ucFirst(cc.a),why:cc.rest?endDot(cc.rest):`${ucFirst(nm)}: ${endDot(cc.a)}`},sec);
      /* reverse, with wrong options from the same family */
      if(f.length>=2){
        const opts=shuffled([d.term,...shuffled(f,hN(d.term)).slice(0,3).map(x=>x.term)],hN(d.def)).map(x=>ACR(x)?x:ucFirst(lcFirst(x)));
        const wrong=f[0]; const H=head?(pl?head+"s":head):(pl?"of these":"term");
        const p=np||part?`Which ${H} ${pl?"are":"is"} ${lcFirst(cc.a)}?`:inf?`Which ${H} means ${lcFirst(cc.a)}?`:`“${endDot(cc.a)}” Which ${H} is this?`;
        add({k:"mc",p:p.replace(/Which of these (are|is)/,"Which of these $1"),opts,ans:opts.findIndex(o=>o.toLowerCase()===d.term.toLowerCase()),why:`${ucFirst(nm)}: ${endDot(cc.a)}${wrong?` ${ucFirst(label(wrong))}, by contrast: ${endDot(concise(wrong.def,90).a)}`:""}`},sec);
      } else if((np||part||inf)&&cc.a.length<=120){
        add({k:"card",p:inf?`What's the word for: ${lcFirst(cc.a)}?`:`What do you call ${lcFirst(cc.a)}?`,a:ucFirst(aOf(nm)+nm),acc:[d.term].concat(d.alt?[d.alt]:[]),why:`${ucFirst(nm)}: ${endDot(cc.a)}`},sec);
      }
      /* an example from the guide → which one is it? */
      if(exm&&f.length>=2){ const ex=exm[1].split(/,\s*|\s+or\s+/).map(x=>clean(x).replace(/^(and|a|an|the)\s+/i,"")).filter(x=>x.length>2&&x.length<50);
        if(ex[0]){ const opts=shuffled([d.term,...f.slice(0,3).map(x=>x.term)],hN(ex[0])).map(x=>ACR(x)?x:ucFirst(lcFirst(x)));
          add({k:"mc",p:`${ucFirst(aOf(ex[0])+ex[0])}: which ${head||"of these"} is it?`,opts,ans:opts.findIndex(o=>o.toLowerCase()===d.term.toLowerCase()),why:`${ucFirst(nm)}: ${endDot(cc.a)} The guide's examples: ${noDot(exm[1])}.`},sec); } }
      /* true/false where the exam has true/false */
      if(mcMode&&f.length&&(np||part)&&di%2===0){ const o=f[di%f.length]; add({k:"mc",p:`True or false: ${ucFirst(label(o))} ${isPlural(o.term)?"are":"is"} ${lcFirst(cc.a)}.`,opts:["True","False"],ans:1,why:`False. That's ${label(d)}. ${ucFirst(label(o))}: ${endDot(concise(o.def,100).a)}`},sec); }
    });
    /* advantages / disadvantages */
    { const by={}; sec.pros.forEach(x=>{ (by[x.about]=by[x.about]||[]).push(x); });
      Object.entries(by).forEach(([about,xs])=>{ const adv=xs.find(x=>/^(adv|pro|ben)/.test(x.kind)), dis=xs.find(x=>/^(dis|con|draw|lim)/.test(x.kind)); const nm=lcFirst(about);
        const p=adv&&dis?`Give one advantage and one disadvantage of ${aOf(nm)}${nm}.`:`Give one ${adv?"advantage":"disadvantage"} of ${aOf(nm)}${nm}.`;
        add({k:"open",p,pts:xs.flatMap(x=>x.text.split(/;\s*(?:and\s+)?/).map(y=>`${ucFirst(x.kind.replace(/s$/,""))}: ${noDot(y)}`)).slice(0,5),mode:"type",selfOnly:true,why:xs.map(x=>`${ucFirst(x.kind)}: ${endDot(x.text)}`).join(" ")},sec); }); }
    /* two or three related terms → compare them */
    { const grp=defs.filter(d=>defs.filter(x=>x.head&&x.head===d.head).length>=2);
      const pair=(grp.length>=2?grp:defs).slice(0,3);
      if(pair.length>=2&&pair.length<=3&&defs.length<=4&&!sec.cmp.length){ const nm=pair.map(label);
        add({k:"open",p:`Compare ${nm.length===2?nm.join(" and "):nm.slice(0,-1).join(", ")+" and "+nm[nm.length-1]}.`,pts:pair.map(d=>`${ucFirst(label(d))}: ${concise(d.def,100).a}`),a:pair.map(d=>`${ucFirst(label(d))}: ${concise(d.def,80).a}`).join(". "),mode:"type",selfOnly:true,why:"The difference between them is what exam questions usually test."},sec); } }
    /* 2. "pre-test (e.g., while, for) and post-test (e.g., do-while) loops" */
    sec.bul.concat(sec.prose,sec.lists.map(x=>x.title)).forEach(t=>{ if(PUA.test(t)) return;
      const groups=[...t.matchAll(/([A-Za-z][\w\-]*(?:\s[\w\-]+){0,3}?)\s*\((?:e\.g\.?,?|such as|for example,?|ex\.|ex:)\s*([^()]{1,80})\)/gi)].map(m=>{ let lb=clean(m[1]); for(let k=0;k<3;k++) lb=lb.replace(/^(between|and|or|the|of|using|use|with|like|differentiating|understanding|recognizing|formatting|applying|managing)\s+/i,"");
        return {label:lb.replace(/^.*\b(using|with|via|through)\s+/i,""),items:m[2].split(/\s*,\s*|\s+or\s+|\s+and\s+/).map(x=>clean(x).replace(/[.;]$/,"")).filter(x=>x&&x.length<30&&!/^(in|on|at|to|for|with|by|from)\b/i.test(x))}; }).filter(g=>g.items.length);
      const tail=(t.match(/\)\s*([a-z][a-z\-]+)\b/i)||[])[1]; const headN=tail&&!/^(and|or|to|for|in|of|the|when|it|is|are)$/i.test(tail)?tail:null;
      if(groups.length>=2){
        groups.forEach((g,gi)=>{ const others=groups.filter((x,j)=>j!==gi).flatMap(x=>x.items); if(!others.length) return;
          const hn=headN?sing(headN):"one"; const right=g.items[0];
          const opts=shuffled([right,...others.slice(0,3)],hN(g.label+right));
          add({k:"mc",p:`Which of these is ${aOf(g.label)}${g.label} ${hn}?`,opts,ans:opts.indexOf(right),why:`${g.items.join(", ")} ${g.items.length>1?"are":"is"} ${g.label}; ${groups.filter((x,j)=>j!==gi).map(x=>`${x.items.join(", ")} ${x.items.length>1?"are":"is"} ${x.label}`).join("; ")}.`},sec);
          if(mcMode) add({k:"mc",p:`True or false: ${others[0]} is ${aOf(g.label)}${g.label} ${hn}.`,opts:["True","False"],ans:1,why:`False: ${others[0]} is ${groups.find(x=>x.items.includes(others[0])).label}. ${ucFirst(g.label)}: ${g.items.join(", ")}.`},sec); });
      } else if(groups.length===1){ const g=groups[0]; const what=g.label.split(" ").slice(-4).join(" "); if(what.length<3||STOP.has(what.toLowerCase())) return;
        const n=g.items.length; let kw=what.match(/^(?:the\s+)?(purpose|use|usage|type|kind|form|reason|benefit|goal)s?\s+of\s+(.+)$/i); if(kw&&/^(purpose|use|usage|reason|benefit|goal)$/i.test(kw[1])&&g.items.every(x=>x.split(/\s+/).length<=2)) kw=["","example",kw[2]]; add({k:"card",p:kw?`Name ${n>1?NUMW[Math.min(n,10)]:"one"} ${kw[1].toLowerCase()}${n>1?(/[^aeiou]y$/.test(kw[1])?"":"s"):""} of ${lcFirst(kw[2])}.`:`Name ${n>1?NUMW[Math.min(n,10)]:"one"} example${n>1?"s":""} of ${lcFirst(what)}.`,a:g.items.join(", "),acc:g.items,why:`The guide's examples of ${lcFirst(what)}: ${g.items.join(", ")}.`},sec); }
    });
    /* 3. formulas → the formula itself, then problems with fresh numbers */
    sec.forms.forEach((f,fi)=>{ const nm=f.name, sym=f.lhs.length<=3;
      add({k:"card",p:`What's the formula for ${ACR(nm.split(" ")[0])||sym?nm:lcFirst(nm)}?`,a:`${f.lhs} = ${f.rhs}`,acc:[f.rhs],why:`${f.lhs} = ${f.rhs}.`},sec);
      const who=sym?f.lhs:f.name;
      const pr=problem(who,f.rhs,hN(f.rhs)+fi); if(pr) add(pr,sec);
      if(sec.forms.length<=2){ const pr2=problem(who,f.rhs,hN(f.rhs)+fi+5021); if(pr2&&pr&&pr2.num!==pr.num) add(pr2,sec); }
    });
    sec.tables.forEach(tb=>{ tableFormulas(tb).forEach((f,fi)=>{ const pr=problem(f.name,f.rhs,hN(f.rhs)+fi,{sample:f.sample}); if(pr) add(pr,sec); }); });
    /* 4. tables of words: row facts (numeric tables are worked examples, used above) */
    sec.tables.forEach(tb=>{ if(!tb.rows.length||tb.head.length<2) return;
      const vals=tb.rows.flatMap(r=>r.slice(1)).map(clean).filter(Boolean); const numeric=vals.filter(v=>/^[\s$€£()+\-−=×x%.,\d UF—–]+$/.test(v)).length;
      if(!vals.length||numeric>vals.length*0.4) return;
      if(!clean(tb.head[0])) tb.head[0]="Item";
      const H0=clean(tb.head[0]).toLowerCase();
      tb.rows.slice(0,25).forEach((r,ri)=>{ const key=clean(r[0]); if(!key||key.length>80) return;
        for(let j=1;j<Math.min(r.length,tb.head.length);j++){ const v=clean(r[j]); if(!v||v.length>160||v==="-"||/^[\s$€£()+\-−=×%.,\d]+$/.test(v)||!clean(tb.head[j])) continue;
          if(tb.made>=24) break; tb.made=(tb.made||0)+1;
          const col=clean(tb.head[j]).toLowerCase(); const others=[...new Set(tb.rows.map(x=>clean(x[j]||"")).filter(x=>x&&x!==v&&x.length<=80))];
          const cn=lcFirst(col.replace(/\s*\([^)]*\)/g,"").replace(/\b(from|in|on) the (ppts?|slides?|lectures?|notes|book|text)\b/ig,"").replace(/^(exact|key|main)\s+/i,"").replace(/\s+/g," ").trim()||col), kq=/[?…!.:]$/.test(key)?`“${key}”`:key, q=/^(what|how|when|why|which)\b/i.test(cn)?`${ucFirst(kq)}: ${cn}?`:`What ${/[^s]s$/.test(cn)&&!/(ss|us|is)$/.test(cn)?"are":"is"} the ${cn} for ${kq}?`;
          if(v.length<=60&&others.length>=3&&(ri+j)%2===0){ const opts=shuffled([v,...shuffled(others,ri+j).slice(0,3)],hN(key+v)); add({k:"mc",p:q,opts,ans:opts.indexOf(v),why:`${key}: ${col} = ${v}.`},sec); }
          else add({k:"card",p:q,a:v,acc:v.length<=30?[v]:undefined,why:`From the ${H0} table: ${key} → ${v}.`},sec); }
      });
    });
    /* 5. code: comments that say what a line does, loop counts, "X is equivalent to Y" */
    { let made=0; const C=sec.code; for(let i=0;i<C.length&&made<5;i++){ const line=C[i];
        const m=line.match(/^\s*(.*?\S)\s*\/\/\s*(.+)$/); const cm=line.match(/^\s*\/\/\s*(.+)$/);
        const eq=(cm?cm[1]:m?m[2]:"").match(/(?:note:\s*)?(.{1,30}?)\s+is equivalent to\s+(.{1,30})$/i);
        if(eq){ if(add({k:"card",p:`In ${lang}, what is ${clean(eq[1])} equivalent to?`,a:clean(eq[2]),acc:[clean(eq[2])],why:`${clean(eq[1])} and ${clean(eq[2])} refer to the same thing.`},sec)) made++; continue; }
        let code=null, say=null;
        if(m&&!/^[{}]+$/.test(m[1])&&m[1].length<=70){ code=m[1]; say=m[2]; }
        else if(cm&&C[i+1]&&!/^\s*\/\//.test(C[i+1])&&clean(C[i+1]).length<=70&&!/[{]\s*$/.test(C[i+1])){ code=clean(C[i+1]).replace(/\s*\/\/.*$/,""); say=cm[1]; }
        if(!code||!say||say.length>90||/^(optional|note|end|main function|definition of|if|else|in all other|otherwise|when|while|for|case|this|it)\b/i.test(say)||/^return 0;?$/.test(code)||/^[}{]/.test(code)) continue;
        say=noDot(say).replace(/^(\w)/,x=>x.toLowerCase()).replace(/^(\w+?)ing\b/,(x,b)=>({display:"display",call:"call",print:"print",prompt:"prompt",read:"read",check:"check",declar:"declare",increment:"increment",calculat:"calculate",comput:"compute",initializ:"initialize",stor:"store",access:"access",assign:"assign",get:"get",sett:"set",updat:"update"})[b]||x);
        const verb=/^(declare|point|get|store|print|display|increment|decrement|prompt|call|check|return|read|initiali[sz]e|assign|access|add|compute|calculate|set|create|loop|iterate|update)\b/i.test(say);
        const p=verb?`Write the ${lang} line that does this: ${say}.`:`Write the ${say} in ${lang}.`;
        if(add({k:"card",p,a:clean(code),acc:[clean(code),clean(code).replace(/;$/,"")],why:`${clean(code)} — ${say}.`},sec)) made++; }
      C.forEach(line=>{ const m=line.match(/for\s*\(\s*(?:int\s+)?(\w+)\s*=\s*(-?\d+)\s*;\s*\1\s*(<=|<|>=|>)\s*(-?\d+)\s*;\s*\1(\+\+|--)\s*\)/);
        if(m){ const a=+m[2], b=+m[4], up=m[5]==="++"; let n=0; for(let v=a;n<1000&&(m[3]==="<"?v<b:m[3]==="<="?v<=b:m[3]===">"?v>b:v>=b);v+=up?1:-1) n++;
          add({k:"num",p:`How many times does the body of this loop run? ${clean(line).replace(/\s*\{.*$/,"")}`,num:n,tol:0,unit:"times",why:`${m[1]} goes from ${a} while ${m[1]} ${m[3]} ${b}: ${n} pass${n===1?"":"es"}.`},sec); } });
      const wl=C.findIndex(l=>/while\s*\(\s*(\w+)\s*<\s*(\d+)\s*\)/.test(l)); if(wl>=0){ const m=C[wl].match(/while\s*\(\s*(\w+)\s*<\s*(\d+)\s*\)/), init=C.slice(0,wl).map(l=>l.match(new RegExp(`\\b${m[1]}\\s*=\\s*(\\d+)`))).filter(Boolean).pop();
        if(init&&C.slice(wl,wl+6).some(l=>new RegExp(`${m[1]}\\+\\+|${m[1]}\\s*\\+=\\s*1`).test(l))) add({k:"num",p:`${m[1]} starts at ${init[1]}. After while (${m[1]} < ${m[2]}) { … ${m[1]}++; } finishes, what is ${m[1]}?`,num:Math.max(+init[1],+m[2]),tol:0,unit:"",why:`The loop stops the first time ${m[1]} < ${m[2]} is false, when ${m[1]} reaches ${Math.max(+init[1],+m[2])}.`},sec); } }
    /* 6. what a thing does, and why: "X compares A to B", "X is Y because Z" */
    { let w=0; sec.prose.concat(sec.bul).forEach(s=>{ s.split(/(?<=[.!?])\s+(?=[A-Z])/).forEach(x=>{ if(w>=3) return; const q=whyQ(x)||whatQ(x); if(q&&add({k:"card",p:q.p,a:q.a,why:q.why},sec)) w++; }); }); }
    /* 7a. the guide's own true/false lines, and "Compare:" lines */
    sec.tf.forEach(x=>{ if(x.ans===null) return; add({k:"mc",p:`True or false: ${endDot(ucFirst(x.s))}`,opts:["True","False"],ans:x.ans?0:1,why:`${x.ans?"True":"False"}${x.why?": "+endDot(ucFirst(x.why)):"."}`},sec); });
    sec.cmp.forEach(ds=>{ add({k:"open",p:`Compare ${ds.map(d=>aOf(lcFirst(d.term))+lcFirst(d.term)).join(" and ")}.`,pts:ds.map(d=>`${ucFirst(d.term)}: ${concise(d.def,100).a}`),a:ds.map(d=>`${ucFirst(d.term)}: ${concise(d.def,80).a}`).join(". "),mode:"type",selfOnly:true,why:"The difference between them is what exam questions usually test."},sec); });
    /* 7. rules → true/false, about half of them flipped */
    { const rs=sec.rules.slice(); sec.prose.forEach(s=>{ s.split(/(?<=[.!?])\s+(?=[A-Z])/).forEach(x=>{ x=clean(x); if(x.length>=25&&x.length<=170&&/\b(not|never|always|only|cannot|must)\b/.test(x)&&!/\$\d|\d{3,}|^[A-Z][a-z]+ [A-Z]/.test(x)&&!PUA.test(x)&&!IMPER.test(x)&&!/^(it|this|that|they|these|those|which|here|there)\b/i.test(x)&&rs.length<6) rs.push({s:noDot(x),why:"",prose:true}); }); });
      sec.bul.concat(sec.prose).forEach(s0=>{ s0.split(/(?<=[.!?])\s+(?=[A-Z])/).forEach(x=>{ x=clean(x); if(rs.length>=6||x.length<25||x.length>170||!/^[A-Z]/.test(x)||!/[.!]$/.test(x)||/[—–:"“”()]|\be\.g\b|^(if|when|once|after|before|exception|also|then|so|but|and|or)\b/i.test(x)||x.split(" ").length<5||!falsify(x,true)||/\$\d|\d{3,}/.test(x)||PUA.test(x)||IMPER.test(x)||/^(it|this|that|they|these|those|which|here|there)\b/i.test(x)||rs.some(r=>r.s===noDot(x))) return; rs.push({s:noDot(x),why:"",prose:true,swap:true}); }); });
      let flips=0, n=0; rs.filter(r=>!/^(also|exception|then|so|but|and|or)\b|^[^.]{1,25}:\s|\b(the list|this list|this section|the table|see above|see below|listed above|listed below)\b/i.test(r.s)&&!/^\S{1,4}[.:]["”]?\s/.test(r.s)&&!/:\s*\S{0,2}$/.test(r.s)&&((r.s.match(/["“”]/g)||[]).length%2===0)).slice(0,5).forEach((r,ri)=>{ const wantFalse=flips<=n/2; const fz=wantFalse?falsify(r.s,!!r.swap):null; n++;
        if(fz){ flips++; add({k:"mc",p:`True or false: ${endDot(fz.f)}`,opts:["True","False"],ans:1,why:`False: ${endDot(r.s)}${r.why?" "+cap(r.why,160):""}`},sec); }
        else if(!r.swap&&(!r.prose||ri<2)) add({k:"mc",p:`True or false: ${endDot(r.s)}`,opts:["True","False"],ans:0,why:`True.${r.why?" "+cap(r.why,180):""}`.replace(/True\.$/,"True: that's the rule as the guide states it.")},sec); }); }
    /* 8. percentages listed together: "75% conformed at least once / 33% … / 25% …" */
    if(sec.pcts.length>=2) sec.pcts.slice(0,3).forEach(x=>{ const vals=[...new Set(sec.pcts.map(y=>y.v).concat(["10%","50%","90%","5%"]))].filter(v=>v!==x.v);
      const opts=shuffled([x.v,...vals.slice(0,3)],hN(x.what)); const ctx=(T||"").replace(/^[A-Z]\.\s*/,"").replace(/\?$/,"");
      add({k:"mc",p:`${ctx?ctx+": w":"W"}hat share ${x.what}?`,opts,ans:opts.indexOf(x.v),why:sec.pcts.map(y=>`${y.v} ${y.what}`).join("; ")+"."},sec); });
    /* 9. lists → name them */
    sec.lists.forEach(L=>{ const its=L.items.map(x=>noDot(x.replace(/\*\*/g,"").replace(/^\d+[.)]\s*/,""))).filter(x=>x.length>=3&&!PUA.test(x)); if(its.length<2||its.length>8) return;
      let t=noDot(L.title||"").replace(/\s*\((examples? below|see below)\)/i,"").replace(/^[A-Z]\.\s+/,""); if(!t||/^(examples?|result|results|note|notes)$/i.test(t)||/\?$/.test(L.title||"")&&sec.qa.length) return;
      const n=its.length; const kind=t.match(/\b(advantages|disadvantages|benefits|drawbacks|causes|reasons|factors|steps|types|kinds|examples|features|properties|components|functions|rules|signs|symptoms|stages|principles|characteristics|techniques|methods)\b/i);
      const numW=t.match(/^(two|three|four|five|six|\d)\s+/i);
      let p;
      if(/^why\b/i.test(t)) p=`${ucFirst(lcFirst(t)).replace(/\?$/,"")}? Give ${n>=3?"two":"one"} reason${n>=3?"s":""}.`.replace(/^Why (companies|people|managers|firms|students) (\w+)\?/i,(x,a,b)=>`Why do ${a.toLowerCase()} ${b}?`);
      else if(/^(how|what|when|which)\b/i.test(t)) return;
      else if(numW) p=`Name the ${lcFirst(t)}.`;
      else if(kind) p=`Name ${n>=3?"two":"the"} ${lcFirst(t)}.`;
      else if(L.fromTitle) return;
      else p=`${ucFirst(lcFirst(t))}: name ${n>=3?"two":"both"}.`;
      add({k:"open",p:p.replace(/\s+/g," "),pts:its.slice(0,6).map(x=>cap(x,110)),a:its.slice(0,4).map(x=>cap(x,70)).join("; "),mode:"type",selfOnly:true,why:`From the guide: ${its.slice(0,4).map(x=>cap(x,60)).join("; ")}.`},sec); });
    /* 10. the guide's own questions */
    const allForms=secs.flatMap(x=>x.forms||[]);
    sec.qa.forEach(q=>{ if(q.a){ const c=concise(q.a,200); add({k:"card",p:q.q,a:c.a,why:c.rest||`From the guide: ${endDot(cap(q.a,160))}`},sec); return; }
      if(/\byou\b/i.test(q.q)&&!/^(what|how|why|explain|describe|name|list|which|when|who)\b/i.test(q.q)||/^(so|did|any questions)\b/i.test(q.q)) return;
      const qw=new Set(words(q.q));
      { const nums=(q.q.match(/\d[\d,]*(?:\.\d+)?/g)||[]).map(x=>+x.replace(/,/g,"")); const lq=q.q.toLowerCase();
        if(nums.length) for(const f of allForms){ const P=parseRHS(f.rhs); if(!P||P.vars.length!==nums.length||!words(f.name).some(w=>qw.has(w))) continue;
          const pos=P.vars.map(v=>{ let b=-1; words(v).forEach(w=>{ const i=lq.indexOf(w); if(i>=0&&(b<0||i<b)) b=i; }); return b; });
          if(pos.some(p=>p<0)){ if(P.vars.length===1) pos[0]=0; else continue; }
          const ord=pos.map((p,i)=>i).sort((a,b)=>pos[a]-pos[b]); const vals=[]; ord.forEach((vi,k)=>{ vals[vi]=nums[k]; });
          let val; try{ val=calc(P.expr,vals); }catch(e){ continue; } if(!isFinite(val)) continue; val=Math.round(val*100)/100;
          const sub=P.expr.replace(/@(\d+)/g,(m,k)=>String(vals[+k])).replace(/\s*\*\s*/g," × ").replace(/\s*\/\s*/g," ÷ ");
          if(add({k:"num",p:q.q,num:val,tol:Number.isInteger(val)?0.5:Math.max(0.01,Math.abs(val)*0.005),unit:"",why:`${f.lhs} = ${f.rhs} = ${sub} = ${val.toLocaleString("en-US")}.`},sec)) return; } }
      { const hit=allDefs.filter(d=>goodDef(d)&&d.term.length>=3&&new RegExp(`\\b${reEsc(d.term.toLowerCase().replace(/s$/,""))}s?\\b`,"i").test(q.q)).filter((d,i,a)=>a.findIndex(x=>x.term.toLowerCase()===d.term.toLowerCase())===i);
        if(hit.length){ add({k:"open",p:q.q.replace(/^[A-Z]\.\s+/,""),pts:hit.slice(0,4).map(d=>`${ucFirst(label(d))}: ${concise(d.def,90).a}`),mode:"type",selfOnly:true,why:`From the guide: ${hit.slice(0,3).map(d=>`${ucFirst(label(d))}: ${endDot(concise(d.def,80).a)}`).join(" ")}`},hit[0].sec); return; } }
      { const cand=[]; secs.forEach(x=>{ x.bul.concat(x.prose).forEach(t=>{ if(PUA.test(t)||/\?$/.test(t)) return; const n=words(t).filter(w=>qw.has(w)&&!/^(explain|describe|why|what|how|difference|between)$/.test(w)).length; if(n>=2) cand.push({t,n,sec:x}); }); });
        cand.sort((a,b)=>b.n-a.n); if(cand.length){ add({k:"open",p:q.q.replace(/^[A-Z]\.\s+/,""),pts:cand.slice(0,3).map(c=>concise(c.t,110).a),mode:"type",selfOnly:true,why:"Key points from the guide."},cand[0].sec); return; } }
      const pts=defs.map(d=>`${ucFirst(label(d))}: ${concise(d.def,90).a}`).concat(sec.bul.map(b=>cap(b,100))).concat(sec.prose.map(p=>concise(p,110).a)).filter(x=>!PUA.test(x)&&words(x).filter(w=>qw.has(w)).length>=2).slice(0,4);
      const notes=sec.prose.filter(p=>!/\?$/.test(p)).map(p=>concise(p,120).a).filter(x=>!PUA.test(x)).slice(0,3);
      if(pts.length) add({k:"open",p:q.q.replace(/^[A-Z]\.\s+/,""),pts,mode:"type",selfOnly:true,why:"Key points from the same part of the guide."},sec);
      else if(notes.length&&sec.qa.length<=3&&/^what (is|are)\b/i.test(q.q)) add({k:"open",p:q.q,pts:notes.slice(0,2),mode:"type",selfOnly:true,why:"From the notes that go with this question."},sec); });
    /* 10b. "✓ right way to say it" vs "✗ wrong ways": pick the right statement */
    { const L=sec.lines.map(l=>clean(unBullet(l))); const ok=[], bad=[];
      L.forEach((l,i)=>{ const m=l.match(/^(?:✓|✔|correct:|right:|do say:?)\s*(?:say:\s*)?(.+)$/i); if(m) ok.push(m[1]);
        const b=l.match(/^(?:✗|✘|×|wrong:|incorrect:|don'?t say:?)\s*(?:all false:?\s*)?(.+)$/i);
        if(b){ let t=b[1]; for(let j=i+1;j<L.length&&j<i+4&&!/^(✓|✔|✗|✘|×)/.test(L[j])&&!/^[A-Z][a-z]+ [a-z]/.test(L[j])||j<i+4&&/^[“"«]|^\d/.test(L[j]||"");j++) t+=" "+L[j]; bad.push(...t.split(/\s+·\s+|"\s*·\s*"|”\s*·\s*“/).map(x=>x.replace(/^["“\s]+|["”.\s]+$/g,"")).filter(x=>x.length>12&&x.length<130&&!/[\ue000-\uf8ff]/.test(x))); } });
      if(ok.length&&bad.length>=2){ const right=ok[0].replace(/[\ue000-\uf8ff]/g,""); const r=right.split(/["”]\s*:\s/)[0].replace(/["“”]/g,"").trim();
        if(r.length>12&&r.length<160){ const opts=shuffled([r,...bad.slice(0,3)],hN(r)); add({k:"mc",p:T?`${ucFirst(T).replace(/[?:.]$/,"")}: which statement is correct?`:"Which statement is correct?",opts,ans:opts.indexOf(r),why:`${endDot(right)} The others are common mistakes the guide warns about.`},sec); } } }
    /* 10c. a value table on one line ("90% 1.645 95% 1.96 99% 2.576"): what value goes with each level? */
    { let ctx=""; const seen=new Set();
      sec.lines.forEach(l0=>{ const l=clean(unBullet(l0)); const pairs=[...l.matchAll(/(\d{2,3}(?:\.\d)?%)\s+(-?\d+(?:\.\d+)?)(?=\s|$)/g)];
        if(pairs.length<2){ if(l&&!/^\d/.test(l)) ctx=l.replace(/[\ue000-\uf8ff]/g," ").split(/:\s|\s{2}|\bfind\b/)[0].replace(/[Φ(]+.*$/,"").trim(); return; }
        const pre=l.slice(0,pairs[0].index).trim(); const c=(pre&&pre.split(" ").length<=6?pre:ctx).replace(/[:\s]+$/,"");
        if(!c||c.split(" ").length>7) return;
        pairs.filter(p=>/^(90|95|99)%$/.test(p[1])).forEach(p=>{ const key=c+p[1]; if(seen.has(key)) return; seen.add(key);
          add({k:"card",p:`${ucFirst(c)}: what value goes with ${p[1]}?`,a:p[2],acc:[p[2]],why:`From the guide's table: ${pairs.map(x=>`${x[1]} → ${x[2]}`).join(", ")}.`},sec); }); }); }
    /* 11. nothing yet for this topic: one key sentence to recall */
    if(items.length===before&&T){ const facts=sec.prose.concat(sec.bul).filter(x=>!PUA.test(x)).map(x=>concise(x,120).a).filter(x=>x.split(" ").length>=5).slice(0,3);
      const keys=[...sec.bold].filter(k=>k.length>=3); let done=false;
      for(const s0 of sec.prose.concat(sec.bul)){ if(done) break; const s=clean(s0); if(s.length>180||s.split(" ").length<7||PUA.test(s)||/\$\d|\s{2}/.test(s)||/[a-z]\s[A-Z][a-z]+ [A-Z][a-z]+/.test(s)) continue;
        const k=keys.find(k=>new RegExp(`\\b${reEsc(k)}\\b`,"i").test(s)&&!new RegExp("^"+reEsc(k),"i").test(s));
        if(!k) continue; if(add({k:"card",p:s.replace(new RegExp(`\\b${reEsc(k)}\\b`,"i"),"_____"),a:k,acc:[k],why:endDot(s)},sec)) done=true; }
      if(!done&&facts.length&&!/^(the )?(big idea|not enough|worked|examples?|summary|overview|misc|other|notes?|review)\b/i.test(T)&&!(/^[a-z]/.test(T)&&T.split(" ").length<=3)) add({k:"open",p:/^(how|why|what|when|which)\b/i.test(T)?`${ucFirst(T.replace(/\?$/,""))}?`:`What are the key ideas of ${lcFirst(T)}?`,pts:facts,a:facts.map(endDot).join(" "),mode:"type",selfOnly:true,why:"These are the main points the guide makes here."},sec); }
    sec.n=items.length-before;
  });
  return {secs:secs.map(s=>({title:s.title,level:s.level,n:s.n,words:words(s.title+" "+s.lines.slice(0,6).join(" "))})),topics,items};
}

/* ---------- 4. units: guide headings, or the class's own units when they match ---------- */
function unitsFor(res,existing,guideName){
  const secs=res.secs.filter(s=>s.title); const units=[], map={};
  const GEN=/^(unit|units|chapter|part|module|section|week|lecture|lesson|topic|topics|review|exam|guide|notes|txt|pdf|docx|pptx|md|from|added|final|midterm)$/; const uw=t=>words(t).filter(w=>!GEN.test(w)&&!/^\d+$/.test(w));
  const ex=(existing||[]).map(u=>({u,w:new Set(uw(u.name+" "+(/^(from|added)\b/i.test(u.blurb||"")?"":u.blurb||"")))}));
  const lvl=Math.min(...secs.map(s=>s.level).concat([9]));
  const blurb=guideName?`From ${cap(guideName,40)}`:"From your study guide";
  /* sections that match one of the class's units go there */
  const rest=[];
  const unum=t=>{ const m=/\b(?:unit|chapter|module|part|week|lecture|lesson|section)\s*(\d+)/i.exec(t||""); return m?m[1]:null; };
  secs.forEach(s=>{ const sw=new Set(uw(s.title)), sn=unum(s.title); let best=null,bs=0,bn=0;
    ex.forEach(e=>{ const en=unum(e.u.name); if(sn&&en&&sn!==en) return;
      let n=0; sw.forEach(w=>{ if(e.w.has(w)) n++; }); let sc=n/Math.max(1,Math.min(sw.size,e.w.size)); if(sn&&en&&sn===en) sc+=1;
      if(sc>bs){ bs=sc; best=e.u; bn=n; } });
    /* one shared word out of two is not enough ("Marine Conservation" is not "Marine Organisms") */
    if(best&&(bs>0.5||(bs===0.5&&bn>=2))) map[s.title]=best.id; else rest.push(s); });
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
