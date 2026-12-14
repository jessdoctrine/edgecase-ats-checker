export function draftApplication(source:string, terms:string[], role:string, company:string, name:string, motivation:string) {
  const score = (line:string) => terms.reduce((n,t)=>n+Number(line.toLowerCase().includes(t.toLowerCase())),0);
  const ranked = (a:string,b:string) => score(b)-score(a);
  const lines = source.trim().split(/\r?\n/).map(s=>s.trim());
  const evidence:string[] = [];
  // Never move a bullet from one employer to another.
  for(let i=0;i<lines.length;i++) {
    if (/^[-*•▪]\s*/.test(lines[i])) {
      let end=i;
      while(end<lines.length && /^[-*•▪]\s*/.test(lines[end])) end++;
      const group=lines.slice(i,end).map(s=>s.replace(/^[-*•▪]\s*/,"• "));
      if (!lines[end] || /^(education|skills|projects|training|certifications|experience)\b/i.test(lines[end]) || /\d{4}/.test(lines[end])) group.sort(ranked);
      lines.splice(i,group.length,...group);
      evidence.push(...group.map(s=>s.slice(2)));
      i=end-1;
    } else if (/^(technical |core )?skills:?$/i.test(lines[i]) && lines[i+1]?.includes(",")) {
      lines[i+1]=lines[i+1].split(",").map(x=>x.trim()).sort(ranked).join(", ");
    }
  }
  const first=lines[0];
  const signer=name.trim() || (/^[\p{L}.'’ -]{2,55}$/u.test(first) && !/summary|resume|experience|skills|profile|objective|education/i.test(first) ? first : "");
  const target=role.trim();
  if (signer && !source.includes(signer)) lines.unshift(signer);
  if (target) lines.splice(signer && lines[0]===signer ? 1 : 0,0,"Target role: "+target);
  if (!evidence.length) {
    const sentences=source.split(/\n|(?<=[.!?])\s+/).map(line=>line.trim());
    evidence.push(...sentences.filter(s=>/^(I |managed |reviewed |built |created |led |designed |evaluated |trained |worked |provided |conducted |delivered |maintained |supported |developed |analyzed |improved |coordinated |assisted |performed |responsible for )/i.test(s)));
  }
  const examples=evidence.filter(s=>s.length>8 && s.length<320 && !s.includes("@")).sort(ranked).slice(0,3);
  const intro="I’m applying for "+(target ? "the "+target+" position" : "the advertised position")+(company.trim() ? " at "+company.trim() : "")+".";
  const narrative=examples.every(s=>/^(I |managed |reviewed |built |created |led |designed |evaluated |trained |worked |provided |conducted |delivered |maintained |supported |developed |analyzed |improved |coordinated |assisted |performed |reduced |increased |implemented |resolved |prepared |supervised )/i.test(s));
  const highlights=narrative ? examples.map((s,i)=>{
    const sentence=/^I /i.test(s) ? s : (i===0 ? "In my work, I " : i===1 ? "I also " : "I ")+s[0].toLowerCase()+s.slice(1);
    return sentence.replace(/[.,;]+$/,"")+".";
  }).join(" ") : "Here are a few examples of the work I’d bring to your team:\n"+examples.map(s=>"• "+s).join("\n");
  const closing="I’d welcome the chance to discuss how my experience could support your team"+(company.trim() ? " at "+company.trim() : "")+". Thank you for considering my application.";
  return {resume:lines.join("\n"),letter:["Dear Hiring Team,",[intro,motivation.trim()].filter(Boolean).join(" "),highlights,closing,"Best regards,\n"+signer].filter(Boolean).join("\n\n"),thin:!examples.length};
}
