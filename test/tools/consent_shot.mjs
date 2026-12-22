// 처음 켤 때 동의 화면 캡처(중계 주소가 있을 때만 뜬다). 아무 데도 보내지 않는다.
import { launch, ROOT } from './launch.mjs';
const a = await launch({ data: '/tmp/pt-consent' + Date.now(), env: { PT_RELAY: 'http://127.0.0.1:9' } });
await a.ui.waitForSelector('#agree'); await a.ui.waitForTimeout(800);
await a.ui.screenshot({ path: ROOT + '/docs/캡처/6_처음_동의화면.png', scale: 'css' });
console.log((await a.ui.innerText('#sheet')).includes('아동 성착취물')); await a.quit(); process.exit(0);
