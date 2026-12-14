import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

export const heading = /^(?:(?:professional|relevant|work|technical|career|core|employment) )?(?:experience|skills|education|projects|certifications|summary|profile|highlights|history|awards|training|volunteering|languages|objective|qualifications):?$/i;

export async function readResume(file: File) {
  if (file.size > 8 * 1024 * 1024) throw Error("Choose a file under 8 MB.");
  if (/\.txt$/i.test(file.name)) return file.text();
  const data = new Uint8Array(await file.arrayBuffer());
  if (/\.docx$/i.test(file.name)) {
    const xml = unzipSync(data, {filter: entry => entry.name === "word/document.xml" && entry.originalSize < 10000000})["word/document.xml"];
    if (!xml) throw Error("Cannot read this document. Paste its text instead.");
    const doc = new DOMParser().parseFromString(strFromU8(xml), "application/xml");
    return Array.from(doc.getElementsByTagNameNS("*","p"), p => {
      const text = Array.from(p.getElementsByTagNameNS("*","t"), n => n.textContent).join("");
      return p.getElementsByTagNameNS("*","numPr").length ? "• " + text : text;
    }).join("\n");
  }
  if (!/\.pdf$/i.test(file.name)) throw Error("Choose a PDF, DOCX or TXT file.");
  const pdf = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({data, isEvalSupported:false});
  try {
    const doc = await task.promise;
    if (doc.numPages > 20) throw Error("Please select a résumé of 20 pages or fewer.");
    const lines: string[] = [];
    for (let i=1;i<=doc.numPages;i++) {
      const page = await doc.getPage(i);
      let line = "";
      for (const item of (await page.getTextContent()).items) {
        if (!("str" in item)) continue;
        line += item.str;
        if (item.hasEOL) { lines.push(line); line = ""; }
      }
      lines.push(line);
    }
    return lines.join("\n");
  } finally { await task.destroy(); }
}

export function wordFile(text: string, resume: boolean) {
  const escape = (s:string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  const body = text.split("\n").map((s,i) => {
    const bold = resume && (!i || heading.test(s.trim()));
    return '<w:p><w:pPr><w:spacing w:after="65"/>' + (bold ? '<w:keepNext/>' : '') + '</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>' +
      (bold ? '<w:b/>' : '') + '<w:sz w:val="' + (bold ? (i ? 25 : 36) : 22) + '"/></w:rPr><w:t xml:space="preserve">' + escape(s) + '</w:t></w:r></w:p>';
  }).join("");
  return zipSync({
    "[Content_Types].xml": strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    "_rels/.rels": strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    "word/document.xml": strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="960" w:bottom="960" w:left="1080" w:right="1080"/></w:sectPr></w:body></w:document>')
  });
}

export function downloadWord(text:string, resume:boolean) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([new Uint8Array(wordFile(text,resume))], {type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"}));
  link.download = resume ? "Resume.docx" : "Cover-Letter.docx";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
