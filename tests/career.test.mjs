import {test} from "node:test";
import assert from "node:assert/strict";
import {draftApplication} from "../app/draft.ts";
import {wordFile} from "../app/documents.ts";
import {unzipSync,strFromU8} from "fflate";

test("prioritizes work within each role and keeps the applicant's numbers",()=>{
  const docs=draftApplication("Jo Test\nExperience\nFirst\n- Reviewed documents\n- Managed SQL reports for 20 clients\n\nSecond\n- Created graphics",["sql"],"Analyst","A & B","","");
  assert.match(docs.resume,/First\n• Managed SQL reports for 20 clients\n• Reviewed documents\n\nSecond\n• Created graphics/);
  assert.match(docs.letter,/I managed SQL reports for 20 clients/);
  assert.match(docs.letter,/Jo Test$/);
  const xml=strFromU8(unzipSync(wordFile(docs.letter,false))["word/document.xml"]);
  assert.match(xml,/A &amp; B/);
});
test("handles prose and flags missing examples",()=>{
  assert.match(draftApplication("Sam Doe\nI reviewed 20 reports.",[],"","","","").letter,/I reviewed 20 reports/);
  assert.equal(draftApplication("Sam Doe\nSkills\nExcel",[],"","","","").thin,true);
});
