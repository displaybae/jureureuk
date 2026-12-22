// Jev 에 묻는 내용. 앱과 중계 서버가 같은 파일을 쓴다(relay/jevtasks.js 는 이 파일의 사본, 시험이 같은지 확인한다).
// 요청·응답 모양: https://openrouter.ai/docs/guides/community/multimodal-decisions , https://docs.typesafe.ai/images
export const MODEL = 'typesafe/jev-1.16';
export const ENDPOINT = 'https://openrouter.ai/api/v1/decisions';
export const PROVIDER = { only: ['typesafe/zdr'], zdr: true, allow_fallbacks: false };   // 처리 뒤 보관하지 않는 경로로만
export const MAX_IMAGES = 8;

/** 기본 목적. 중계로 보낼 때는 이 이름표만 쓸 수 있다. */
export const PRESET = {
  food: 'Food, drinks, a meal or dessert is the main subject.',
  people: 'People are the main subject: a portrait, selfie, or friends and family posing.',
  pet: 'A pet or another animal is the main subject.',
  travel: 'Sightseeing: a landmark, famous or historic building, temple, palace, city street, canal or city view.',
  scenery: 'Natural scenery without a landmark: sea, beach, mountain, forest, fog, snow, sunset, sky or stars.',
  event: 'An event in progress: wedding, concert, graduation, party, ceremony or festival.',
  doc: 'A document, receipt, letter, form, ticket, note or printed page.',
  screen: 'A screenshot of a phone, computer, app or website.',
  etc: 'None of the other options describes the main subject.',
};
const img = b64 => ({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } });

/** 사진 한 장: 목적 + 흐림 + 눈 감음을 한 번에 묻는다(사진 토큰은 한 번만 든다). criteria: {이름표: 설명} */
export function lookBody(b64, criteria) {
  return {
    model: MODEL, provider: PROVIDER, state: [img(b64)],
    questions: {
      purpose: { type: 'choice', instructions: 'Sort this photo into an album by its main subject. Which album fits best?', criteria },
      blur: { type: 'noul', instructions: 'Is this photo a failed shot because of camera shake or missed focus, so that even its main subject is blurry?', criteria: { true: 'The main subject itself is clearly smeared, shaken or out of focus.', false: 'The main subject is acceptably sharp, or only the background is soft, or the softness is fog, night, water or art on purpose.' } },
      eyes: { type: 'noul', instructions: 'Is the main person caught with their eyes closed by a blink?', criteria: { true: 'A main person is facing the camera with closed eyes.', false: 'Eyes are open, or no person, or the person is sleeping, laughing or looking down on purpose.' } },
    },
  };
}
/** 비슷한 사진 묶음에서 가장 잘 나온 한 장 */
export function bestBody(list) {
  const criteria = {}; list.forEach((b, i) => { criteria['photo_' + (i + 1)] = img(b); });
  return {
    model: MODEL, provider: PROVIDER, state: 'Several nearly identical photos of the same moment were taken. Only one will be kept.',
    questions: { best: { type: 'choice', instructions: 'Which photo came out best? Prefer the one whose main subject is sharpest, with open eyes, good expression, good exposure and nothing cut off.', criteria } },
  };
}
export function readLook(r) {
  const a = r?.answers || {}, num = v => (typeof v === 'number' && v >= 0 && v <= 1 ? v : null);
  if (a.purpose?.type !== 'choice' || typeof a.purpose.choice !== 'string') throw new Error('BAD_ANSWER');
  return { purpose: a.purpose.choice, p: num(a.purpose.probabilities?.[a.purpose.choice]), all: a.purpose.probabilities || {}, blur: num(a.blur?.noul), eyes: num(a.eyes?.noul) };
}
export function readBest(r) {
  const b = r?.answers?.best, m = /^photo_(\d+)$/.exec(b?.choice || ''); if (!m) throw new Error('BAD_ANSWER');
  return { best: m[1] - 1, p: b.probabilities?.[b.choice] ?? null };
}
export const usageOf = r => ({ tokens: r?.usage?.input_tokens || 0, cost: r?.usage?.cost || 0 });
