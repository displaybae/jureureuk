// 개발용: Jev 요청·응답 모양 확인. 키는 환경변수로만 받는다.
import fs from 'node:fs';
const key = process.env.OPENROUTER_API_KEY;
const img = fs.readFileSync(process.argv[2]).toString('base64');
const body = {
  model: 'typesafe/jev-1.16', provider: { zdr: true },
  state: [{ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + img } }],
  questions: {
    purpose: { type: 'choice', instructions: 'What is this photo mainly of?', criteria: { food: 'Food or drink', person: 'People', landscape: 'Scenery', other: 'None of these' } },
    blur: { type: 'noul', instructions: 'The photo is blurry.' },
  },
};
const t = Date.now();
const r = await fetch('https://openrouter.ai/api/v1/decisions', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
console.log(r.status, Date.now() - t, 'ms', (await r.text()).slice(0, 1200));
