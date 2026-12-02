#!/usr/bin/env node
// Checks every question's source page exists on Wikipedia and that the answer appears in the article.
// Run from a machine with internet access: npm run questions:validate
import { QUESTIONS, PRESETS } from '../data/questions.mjs';

const API = 'https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts|pageprops&explaintext=1&ppprop=disambiguation&origin=*&titles=';

function patterns(answer, format) {
  if (format === 'mya') return answer >= 1000 ? [String(answer / 1000), String(answer)] : [String(answer)];
  if (answer < 0) return [`${-answer} BC`, `${-answer}\u00a0BC`, `${-answer} BCE`];
  return [String(answer)];
}

let problems = 0;
for (const [, , preset, answer, , page, text] of QUESTIONS) {
  const title = decodeURIComponent(page);
  const res = await fetch(API + encodeURIComponent(title)).then((r) => r.json());
  const p = Object.values(res.query.pages)[0];
  const format = PRESETS[preset][0];
  if ('missing' in p) { problems++; console.log(`MISSING PAGE  ${title}  (${text})`); continue; }
  if (p.pageprops && 'disambiguation' in p.pageprops) { problems++; console.log(`DISAMBIGUATION ${title}`); continue; }
  if (!patterns(answer, format).some((s) => (p.extract || '').includes(s))) {
    problems++; console.log(`ANSWER NOT FOUND ${answer} in ${title}  (${text})`);
  }
}
console.log(problems ? `${problems} question(s) need review.` : `All ${QUESTIONS.length} questions passed.`);
process.exit(problems ? 1 : 0);
