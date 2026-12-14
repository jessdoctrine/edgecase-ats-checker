"use client";

import { flushSync } from "react-dom";
import { useMemo, useState, useEffect } from "react";
import "./report.css";
import "./accessibility.css";
import "./career.css";
import { downloadWord, heading, readResume } from "./documents";
import { draftApplication } from "./draft";

const STOP = new Set("a an and are as at be by for from has have in into is it its of on or our that the their this to with will you your we they who using use preferred required including plus per years year".split(" "));
const LOW_VALUE = new Set("ability abilities applicant applicants candidate candidates company duties duty employer employment excellent ideal individual job jobs opportunity position qualifications qualified requirement requirements responsibilities responsibility responsible role roles team teams work working works help helps helped strong knowledge experience experienced support supporting supported various other good great must should ensure ensuring provide providing looking seeking include includes including day daily environment professional professionals successful success preferred required minimum related relevant".split(" "));
const ACTION = ["managed", "led", "built", "improved", "reduced", "increased", "trained", "operated", "coordinated", "maintained", "performed", "inspected", "supported", "delivered", "supervised", "created", "developed", "analyzed", "resolved", "monitored", "implemented", "prepared", "reviewed"];
const SECTIONS = ["experience", "skills", "education"];

function words(text: string) {
  return (text.toLowerCase().match(/[a-z][a-z0-9+#.]{1,}/g) || []).filter((word) => !STOP.has(word));
}

function cleanToken(token: string) {
  return token.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9+#.]+$/g, "");
}

function meaningful(token: string) {
  const word = cleanToken(token);
  return word.length > 2 && !STOP.has(word) && !LOW_VALUE.has(word) && !/^\d+$/.test(word);
}

function extractSignals(text: string) {
  const scores = new Map<string, number>();
  const rawLines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const bodyLines = rawLines.length > 1 ? rawLines.slice(1) : rawLines;
  const lines = bodyLines.join("\n").split(/\n|[;.!?,:]/).map((line) => line.trim()).filter(Boolean);

  for (const line of lines) {
    const tokens = (line.match(/[A-Za-z][A-Za-z0-9+#.]{1,}/g) || []).map(cleanToken);
    tokens.forEach((token) => {
      if (meaningful(token)) scores.set(token, (scores.get(token) || 0) + 1);
    });
    for (const size of [2]) {
      for (let index = 0; index <= tokens.length - size; index++) {
        const group = tokens.slice(index, index + size);
        if (group.every(meaningful)) {
          const phrase = group.join(" ");
          scores.set(phrase, (scores.get(phrase) || 0) + 5);
        }
      }
    }
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1] || b[0].split(" ").length - a[0].split(" ").length);
  const selected: string[] = [];
  for (const [term] of ranked) {
    if (selected.some((chosen) => chosen.includes(term) || term.includes(chosen) && chosen.split(" ").length > 1)) continue;
    selected.push(term);
    if (selected.length === 28) break;
  }
  return selected;
}

function hasTerm(text: string, term: string) {
  return text.toLowerCase().includes(term.toLowerCase());
}

function listText(items: string[]) {
  if (!items.length) return "verified strengths";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

function resumeLines(text: string) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const bullets = lines.filter((line) => /^[-•*]/.test(line));
  const candidates = bullets.length ? bullets : lines.filter((line) => line.length >= 35 && line.length <= 220 && !/^(experience|skills|education|summary|objective)$/i.test(line));
  return candidates.map((line) => line.replace(/^[-•*]\s*/, "")).slice(0, 20);
}

function polishBullet(source: string) {
  let revised = source.trim().replace(/[.;,]+$/, "");
  revised = revised.replace(/^responsible for\s+/i, "Handled ").replace(/^duties included\s+/i, "Performed ").replace(/^helped (to )?/i, "Supported ");
  revised = revised.charAt(0).toUpperCase() + revised.slice(1);
  return `${revised}.`;
}

function makeSuggestions(resume: string, jobSignals: string[]) {
  return resumeLines(resume).map((source) => {
    const sourceWords = new Set(words(source));
    const signals = jobSignals.filter((term) => {
      const signalWords = term.split(" ").filter(meaningful);
      return signalWords.length > 0 && signalWords.every((word) => sourceWords.has(word) || sourceWords.has(`${word}s`) || sourceWords.has(word.replace(/s$/, "")));
    }).slice(0, 2);
    const action = ACTION.some((verb) => source.toLowerCase().includes(verb));
    const number = /\d/.test(source);
    const relevance = signals.length * 4 + (action ? 2 : 0) + (number ? 1 : 0);
    const note = signals.length
      ? `Connects directly to ${listText(signals)} in the target job.`
      : "Clarifies the verified duty. Add scope or a result only if you can support it.";
    return { source, revised: polishBullet(source), note, relevance };
  }).sort((a, b) => b.relevance - a.relevance).slice(0, 3);
}

function analyzeText(resume:string, job:string) {
    const jobTerms = extractSignals(job);
    const matched = jobTerms.filter((term) => hasTerm(resume, term));
    const missing = jobTerms.filter((term) => !hasTerm(resume, term)).slice(0, 10);
    const keywordScore = jobTerms.length ? Math.round((matched.length / jobTerms.length) * 100) : 0;
    const foundSections = SECTIONS.filter((section) => new RegExp(`(^|\\n)\\s*${section}`, "i").test(resume));
    const bullets = resume.split("\n").filter((line) => /^\s*[-•*]/.test(line));
    const strongBullets = bullets.filter((line) => ACTION.some((verb) => line.toLowerCase().includes(verb)) && /\d/.test(line));
    const evidenceScore = bullets.length ? Math.min(100, Math.round((strongBullets.length / bullets.length) * 75) + 25) : 20;
    const hasContact = /[\w.+-]+@[\w.-]+\.\w{2,}|(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/.test(resume);
    const readableLines = resume.split("\n").filter(Boolean).filter((line) => line.length < 140).length;
    const allLines = resume.split("\n").filter(Boolean).length || 1;
    const formattingScore = Math.min(100, foundSections.length * 20 + (bullets.length >= 3 ? 20 : bullets.length * 5) + (hasContact ? 15 : 0) + (readableLines / allLines >= .8 ? 5 : 0));
    const contentScore = Math.round(keywordScore * .7 + evidenceScore * .3);
    const title = job.split("\n").find((line) => line.trim().length > 3 && line.trim().length < 80)?.trim() || "Target Role";
    const summary = matched.length ? "Your résumé and the listing both mention " + listText(matched.slice(0,4)) + ". Lead with a specific example you can explain in an interview." : "No shared terms found. Review the posting and add an example only if it reflects work you did.";
    const suggestions = makeSuggestions(resume, [...matched, ...missing]);
    return { matched, missing, keywordScore, formattingScore, evidenceScore, contentScore, foundSections, bullets, hasContact, title, summary, suggestions };
}


function review(question: string, resume: string, job: string) {
  if (!resume.trim() || !job.trim()) return "Enter your résumé and the target job above first so I can review them together.";
  const resumeWords = new Set((resume.toLowerCase().match(/[a-z][a-z0-9+#.]{2,}/g) || []));
  const jobWords = [...new Set(job.toLowerCase().match(/[a-z][a-z0-9+#.]{2,}/g) || [])];
  const ignored = new Set(["the","and","for","with","that","this","from","are","your","you","our","job","work","role","team","required","preferred","experience"]);
  const missing = jobWords.filter((word) => !ignored.has(word) && !resumeWords.has(word)).slice(0, 6);
  const bullets = resume.split("\n").map((line) => line.trim()).filter((line) => /^[-•*]/.test(line));
  const weakBullet = bullets.find((line) => !/\d/.test(line) || !/\b(led|built|improved|reduced|increased|created|analyzed|reviewed|managed|resolved|trained|evaluated|tested)\b/i.test(line));
  const lowerQuestion = question.toLowerCase();
  let answer: string;
  if (/bullet|rewrite|improve one/.test(lowerQuestion)) {
    answer = weakBullet
      ? `Start with this bullet: “${weakBullet.replace(/^[-•*]\s*/, "")}” Make the action clearer, then add truthful scope or impact if you have it. A useful structure is: action + what you handled + why it mattered. I won’t add a number or result that your resume does not support.`
      : "Paste at least one experience bullet beginning with a dash or bullet symbol. I’ll identify the clearest place to strengthen without inventing duties or results.";
  } else if (/missing|term|keyword|skill/.test(lowerQuestion)) {
    answer = missing.length
      ? `Check these job-specific terms first: ${missing.join(", ")}. Add only the ones your actual experience supports, and place them inside evidence—not a keyword list. If a term is unfamiliar or untrue, leave it out.`
      : "Your resume already covers much of the job’s language. Focus next on making the evidence behind those terms easier to see in your experience bullets.";
  } else {
    answer = weakBullet
      ? `Your best first move is strengthening this bullet: “${weakBullet.replace(/^[-•*]\s*/, "")}” Lead with a clear action and add truthful scope, frequency, or impact if your experience supports it. After that, review ${missing.slice(0, 3).join(", ") || "the job’s most repeated skills"}.`
      : `Start by reviewing ${missing.slice(0, 4).join(", ") || "your strongest matching skills"}. Connect each truthful match to a specific example instead of adding standalone keywords.`;
  }
  return answer;
}

export default function Home() {
  const [session, setSession] = useState(0);
  useEffect(() => {
    // Clear controlled fields before a browser stores a back/forward snapshot.
    const clear = () => flushSync(() => setSession(n => n + 1));
    const restore = (event: PageTransitionEvent) => { if (event.persisted) clear(); };
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  return <Builder key={session} />;
}

function Builder() {

  const [job, setJob] = useState("");
  const [ran, setRan] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; text: string }[]>([
    { role: "assistant", text: "Hi — I’m Ask EdgeCase. Paste your resume and target job above, then ask me what to strengthen. I’ll stay grounded in what you actually provided." },
  ]);

  const [fields,setFields] = useState({name:"",contact:"",summary:"",experience:"",skills:"",education:"",extra:""});
  const [guided,setGuided] = useState(false);
  const [role,setRole] = useState("");
  const [company,setCompany] = useState("");
  const [motivation,setMotivation] = useState("");
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [draft,setDraft] = useState({resume:"",letter:"",thin:false});
  const [tab,setTab] = useState<"resume"|"letter">("resume");
  const [edited,setEdited] = useState(false);
  const [snapshot,setSnapshot] = useState("");
  const [pasted,setPasted] = useState("");
  const resume = guided ? [fields.name,fields.contact,fields.summary && "\nSummary\n"+fields.summary,fields.experience && "\nExperience\n"+fields.experience,fields.skills && "\nSkills\n"+fields.skills,fields.education && "\nEducation\n"+fields.education,fields.extra].filter(Boolean).join("\n") : pasted;
  const inputKey = JSON.stringify([resume,job,role,company,motivation]);
  const report = useMemo(()=>analyzeText(resume,job),[resume,job]);
  const revised = useMemo(()=>analyzeText(draft.resume,job),[draft.resume,job]);
  const ready = resume.trim().length >= 40 && job.trim().length >= 40 && (!guided || !!(fields.name.trim() && fields.experience.trim()));
  async function upload(file:File) {
    if (pasted && !confirm("Replace your pasted résumé with this file?")) return;
    setBusy(true);
    try {
      const content=(await readResume(file)).trim();
      if(!content) throw Error("No text found. For scanned PDFs, paste the text instead.");
      setPasted(content);
      setNotice("Imported. Check the text and line breaks before continuing.");
    } catch(e) {setNotice(e instanceof Error ? e.message+" You can also paste text." : "Unable to import. Paste the text instead.");}
    finally {setBusy(false);}
  }
  function analyze() {
    if(edited && !confirm("Replace your edited drafts with new ones?")) return;
    const inferred=job.trim().split("\n")[0].replace(/^(job title|role|position):\s*/i,"");
    const title=role.trim() || (inferred.length<60 && !/[.!?]/.test(inferred) && !/^(we |our |seeking|about|looking|job description|responsibilities|requirements)/i.test(inferred) ? inferred : "");
    setDraft(draftApplication(resume,report.matched,title,company,guided ? fields.name : "",motivation));
    setTab("resume"); setEdited(false); setRan(true); setSnapshot(inputKey);
    requestAnimationFrame(()=>document.getElementById("drafts")?.focus());
  }

  const askEdgeCase = (suggestedQuestion?: string) => {
    const prompt = (suggestedQuestion || question).trim();
    if (!prompt) return;
    const answer = review(prompt, resume, job);
    setMessages(current => [...current, {role:"user",text:prompt}, {role:"assistant",text:answer}]);
    setQuestion("");
  };

  return <>
    <a className="skipLink" href="#main-content">Skip to main content</a>
    <main id="main-content">
    <header className="nav"><a href="#main-content" className="wordmark"><span aria-hidden="true">E</span>EdgeCase Labs</a><nav><a href="#workspace">Builder</a><a href="#about">About</a><a href="#ask-edgecase-title">Ask EdgeCase</a></nav></header>
    <section className="hero"><div className="eyebrow">CAREER TOOLS</div><h1>Make your experience count.</h1>
      <p className="intro">Tailor your résumé to fit your target job.<br/>Simple, clear, and designed to help you stand out.</p><p>Check your résumé against a job posting, then edit and download a tailored résumé and cover letter. Free, with no sign-up.</p></section>
    <section className="workspace" id="workspace">
      <div className="inputCard"><div className="inputHead"><span>01</span><h2>Your résumé</h2></div>
      <div className="switch"><button aria-pressed={!guided} onClick={()=>setGuided(false)}>Paste or upload</button><button aria-pressed={guided} onClick={()=>setGuided(true)}>Start from scratch</button></div>
      {guided ? <div className="fields">{(Object.keys(fields) as (keyof typeof fields)[]).map(k=>{
        const label={name:"Full name *",contact:"Email, phone and location",summary:"Professional summary",experience:"Experience *",skills:"Skills",education:"Education",extra:"Projects or certifications"}[k];
        const hint={name:"Your name",contact:"Contact details",summary:"What you do best",experience:"Job title · Employer · Dates\n- What you did\n- What changed as a result\n\nRepeat for each role",skills:"Separate with commas",education:"Degree, school, year",extra:"Include a heading for each section"}[k];
        return <label key={k}>{label}<textarea autoComplete="off" rows={k==="experience"?7:k==="name" || k==="contact"?1:2} value={fields[k]} placeholder={hint} onChange={e=>setFields({...fields,[k]:e.target.value})}/></label>;
      })}</div> : <>
      <textarea autoComplete="off" aria-label="Resume text" disabled={busy} value={pasted} onChange={e=>setPasted(e.target.value)} placeholder="Paste your résumé here. Use a dash or bullet for each achievement."/>
      <label className="upload">{busy ? "Reading…" : "↑  Upload résumé"}<input autoComplete="off" type="file" disabled={busy} accept=".pdf,.docx,.txt" onChange={e=>{const file=e.target.files?.[0];if(file) void upload(file);e.target.value="";}}/></label> <span className="hint">PDF, DOCX or TXT · 8 MB</span>
      <p role="status">{notice}</p></>}
      </div>
      <div className="inputCard"><div className="inputHead"><span>02</span><h2>Target job</h2></div>
      <div className="pair"><input autoComplete="off" aria-label="Job title" placeholder="Job title" value={role} onChange={e=>setRole(e.target.value)}/><input autoComplete="off" aria-label="Company" placeholder="Company" value={company} onChange={e=>setCompany(e.target.value)}/></div>
      <textarea autoComplete="off" aria-label="Job description" value={job} onChange={e=>setJob(e.target.value)} placeholder="Paste the job description, including responsibilities and requirements."/>
      <input autoComplete="off" aria-label="Why this role" placeholder="Optional: Why do you want this role?" value={motivation} onChange={e=>setMotivation(e.target.value)}/>
      </div>
    </section>
    <div className="runRow"><button onClick={analyze} disabled={!ready || busy}>{ran?"Refresh drafts":"Check match & create drafts"} <span>→</span></button><p>{!ready ? "Enter at least 40 characters per side"+(guided?" and complete the required fields.":".") : "Leaving this page clears your work. Download your drafts first."}</p></div>
    {ran && <><section id="drafts" tabIndex={-1}>
      {snapshot!==inputKey && <p role="status">Inputs changed. Refresh drafts above to use your new details.</p>}
      <div className="inputHead"><span>03</span><h2>Review your application</h2></div>
      <p>We prioritize relevant bullets within each role and use your examples in the letter. Check all details before sending.</p>
      <div className="scores"><strong>Content match &nbsp; {report.contentScore} → {revised.contentScore}/100</strong><span>Formatting &nbsp; {report.formattingScore}% → {revised.formattingScore}%</span><a href="#report">View original analysis ↓</a></div>
      <div className="switch"><button aria-pressed={tab==="resume"} onClick={()=>setTab("resume")}>Résumé</button><button aria-pressed={tab==="letter"} onClick={()=>setTab("letter")}>Cover letter</button></div>
      {tab==="letter" && draft.thin && <p>Add a specific work example to your letter or add bullet points to your original résumé and refresh.</p>}
      <textarea autoComplete="off" key={tab} aria-label={tab==="resume"?"Edit résumé":"Edit cover letter"} value={draft[tab]} onChange={e=>{setDraft({...draft,[tab]:e.target.value});setEdited(true);}}/>
      <div className="exports"><button disabled={!draft[tab].trim()} onClick={()=>downloadWord(draft[tab],tab==="resume")}>Download Word</button><button disabled={!draft[tab].trim()} onClick={()=>window.print()}>Print / Save PDF</button></div>
    </section>
    <section id="report" className="results">
      <div className="resultTop"><div className="scoreDial" style={{ "--score": `${report.contentScore * 3.6}deg` } as React.CSSProperties}><div><strong>{report.contentScore}</strong><small>/100</small></div></div><div><div className="eyebrow">CONTENT ALIGNMENT</div><h2>{report.title}</h2><p>This score measures relevant language and evidence only. Formatting readiness is reported separately and does not change this score.</p></div></div>
      <div className="scoreSplit"><div><h3>Content alignment</h3><Metric name="Relevant language" value={report.keywordScore}/><Metric name="Achievement evidence" value={report.evidenceScore}/></div><div className="readinessCard"><span>FORMATTING READINESS</span><strong>{report.formattingScore}%</strong><p>Basic headings, contact details, bullet structure, and readable line length.</p></div></div>
      <div className="reportGrid">
        <article><div className="kicker orange">HIGH VALUE GAPS</div><h3>Priority language to review</h3><p className="muted">Generic hiring words are filtered out. Add a term only when it truthfully describes the candidate’s experience.</p><div className="chips">{report.missing.length ? report.missing.map((term) => <span key={term}>{term}</span>) : <span className="good">Strong coverage</span>}</div></article>
        <article><div className="kicker">FORMATTING CHECK</div><h3>Formatting readiness</h3><ul>{SECTIONS.map((section) => <li key={section} className={report.foundSections.includes(section) ? "pass" : "warn"}><b>{report.foundSections.includes(section) ? "✓" : "!"}</b> {section[0].toUpperCase() + section.slice(1)} heading {report.foundSections.includes(section) ? "detected" : "not detected"}</li>)}<li className={report.bullets.length >= 3 ? "pass" : "warn"}><b>{report.bullets.length >= 3 ? "✓" : "!"}</b> {report.bullets.length} bullet lines detected</li><li className={report.hasContact ? "pass" : "warn"}><b>{report.hasContact ? "✓" : "!"}</b> Contact detail {report.hasContact ? "detected" : "not detected"}</li></ul></article>
        <article className="bulletCoach"><div className="kicker">GROUNDED BULLET COACH</div><h3>Suggestions based on this resume</h3>{report.suggestions.length ? report.suggestions.map((item, index) => <div className="bulletSuggestion" key={`${item.source}-${index}`}><p className="sourceLine"><span>Original</span>{item.source}</p><p className="suggestionLine"><span>Polished</span>{item.revised}</p><small>{item.note}</small></div>) : <p className="muted">Add a few experience bullets to receive grounded suggestions.</p>}<p className="muted">No metrics, credentials, or duties are invented.</p></article>
        <article><div className="kicker">MATCHED LANGUAGE</div><h3>Shared terms</h3><div className="copyBox">{report.summary}</div><p className="muted">Content = 70% relevant language + 30% achievement evidence. This is an estimate, not a hiring prediction.</p></article>
      </div>
    </section></>}
    <section id="about" className="founder">
      <div className="founderPhoto"><img src="/founder.jpeg" alt="Jess, founder of EdgeCase Labs" /></div>
      <div className="founderStory">
        <h2>Why I built EdgeCase Labs</h2>
        <p className="founderLead">The idea for EdgeCase Labs came to me after a recruiter representing Apple reached out. Their message appeared to contain leftover language from an AI template.</p>
        <p>It made the hidden process feel suddenly visible. Candidate tracking, automated filters, and labels like “low effort” can shape how someone sees you before another person has a chance to fully consider your experience.</p>
        <p>I built this tool to make that process more transparent. EdgeCase Labs shows you how your résumé lines up with a job posting, offers suggestions grounded in your experience, and explains what you can improve and why.</p>
        <p><strong>Your data stays private.</strong> The résumé checker, document builder, and Ask EdgeCase all run in your browser. When you leave this page, the app clears your entries, drafts, and chat. Files you download stay on your device.</p>
        <a className="contactLink" href="mailto:jess@edgecaselabs.info"><span>CONTACT</span>jess@edgecaselabs.info</a>
        <div className="founderTitle"><i></i><div><strong>Founder</strong><small>EDGECASE LABS</small></div></div>
      </div>
    </section>
    <section className="askEdgeCase" aria-labelledby="ask-edgecase-title">
      <div className="askIntro">
        <div className="eyebrow">PRIVATE GUIDED RESUME ANALYSIS</div>
        <h2 id="ask-edgecase-title">Ask EdgeCase.</h2>
        <p>Get help understanding your match, strengthening a bullet, or deciding which missing terms are truthful enough to add.</p>
        <div className="askGuardrails"><span>Grounded in your text</span><span>No invented experience</span><span>Not saved</span></div>
      </div>
      <div className="assistantShell">
        <div className="assistantBar"><div><i></i><strong>ASK EDGECASE</strong></div><span>PRIVATE SESSION</span></div>
        <div className="assistantMessages" aria-live="polite">
          {messages.map((message, index) => <div key={index} className={`chatMessage ${message.role}`}><span>{message.role === "assistant" ? "E" : "YOU"}</span><p>{message.text}</p></div>)}
        </div>
        <div className="quickQuestions">
          {["What should I strengthen first?", "Which missing terms are worth adding?", "Help me improve one bullet."].map((item) => <button key={item} onClick={() => askEdgeCase(item)}>{item}</button>)}
        </div>
        <form className="assistantForm" onSubmit={(event) => { event.preventDefault(); askEdgeCase(); }}>
          <label htmlFor="edgecase-question">Ask about your resume</label>
          <div><input autoComplete="off" id="edgecase-question" value={question} maxLength={500} onChange={(event) => setQuestion(event.target.value)} placeholder="What could make my experience clearer?"/><button disabled={!question.trim()} aria-label="Send question">→</button></div>
        </form>
        <p className="assistantPrivacy">Questions are answered in this browser. Your résumé and job posting stay on your device.</p>
      </div>
    </section>
    <footer><div className="brand"><span>EDGECASE LABS</span></div><p>Built to clarify fit, not game hiring systems.</p><a href="mailto:jess@edgecaselabs.info">jess@edgecaselabs.info</a></footer>
    </main>
    {ran && <div className="paper">{draft[tab].split("\n").map((line,i)=>tab==="resume" && (i===0 || heading.test(line.trim())) ? <strong key={i}>{line}</strong> : <div key={i}>{line || "\u00a0"}</div>)}</div>}
  </>;
}

function Metric({ name, value }: { name: string; value: number }) {
  return <div className="metric"><div><span>{name}</span><b>{value}%</b></div><div className="bar" role="progressbar" aria-label={name} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${value}%` }}/></div></div>;
}
