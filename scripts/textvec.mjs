// 기본 목적 문장의 벡터를 미리 계산해 src/shared/textvec.js 로 저장(첫 실행 때 큰 글 모델을 안 켜도 되게). 문장을 바꾸면 다시 돌린다.
import fs from 'node:fs'; import path from 'node:path'; import { launch, ROOT } from '../test/tools/launch.mjs'; import { CATS, BLUR_TEXT, PLAIN } from '../src/shared/judge.js'; import { pack } from '../src/shared/analyze.js';
const l = [...new Set([...CATS.flatMap(c => c.p), ...BLUR_TEXT.flat(), ...PLAIN])], had = path.join(ROOT, 'src/shared/textvec.js'); fs.writeFileSync(had, 'export const VEC = {};\n'); const a = await launch({ data: '/tmp/pt-textvec' });
await a.ui.waitForFunction(() => window.__pt); const v = await a.ui.evaluate(l => window.__pt.ask('texts', l), l);
fs.writeFileSync(path.join(ROOT, 'src/shared/textvec.js'), '// scripts/textvec.mjs 가 만든 파일(손대지 않기)\nexport const VEC = {\n' + l.map((t, i) => `  ${JSON.stringify(t)}: '${pack(v[i])}',\n`).join('') + '};\n'); console.log(l.length); await a.quit(); process.exit(0);
