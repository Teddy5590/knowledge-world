// The campus. Names follow the university's own site plans and English signs:
// Jianguo, Jieren and Main campus "平面圖說明" pages on www.tcu.edu.tw.
// The pictures are our own 3D models, built from OpenStreetMap outlines (see map-source/README.md). Change names in the game under "Campus".
// The guides are invented characters.

export const CAMPUSES = [
  { id: 'jianguo', en: 'Jianguo Campus', zh: '建國校區' },
  { id: 'jieren', en: 'Jieren Campus', zh: '介仁校區' },
  { id: 'main', en: 'Main Campus', zh: '中央校區' },
];

// sign: where the name tag stands in the picture, as [across, down] between 0 and 1. near: the same on a small screen. The real position of each place is in view.js.
export const PLACES = [
  { id: 'jg-lib', campus: 0, sign: [0.66, 0.40], near: [0.50, 0.30], en: 'Library', zh: '圖書館', guide: { en: 'Librarian Lin', zh: '林館員' } },
  { id: 'jg-zhihui', campus: 0, sign: [0.50, 0.55], near: [0.68, 0.50], en: 'Zhi-Hui Building', zh: '智慧樓', guide: { en: 'Senior Kai', zh: '凱學長' } },
  { id: 'jr-act', campus: 1, sign: [0.30, 0.50], near: [0.42, 0.44], en: 'Student Activity Center', zh: '學生活動中心', guide: { en: 'Club leader Mei', zh: '社長小美' } },
  { id: 'jr-lib', campus: 1, sign: [0.72, 0.52], near: [0.67, 0.47], en: 'Library', zh: '圖書館', guide: { en: 'Teacher Wen', zh: '文老師' } },
  { id: 'mn-herb', campus: 2, sign: [0.27, 0.56], near: [0.30, 0.57], en: 'Herb Garden', zh: '中草藥園', guide: { en: 'Mugwort the cat', zh: '藥園貓艾草' } },
  { id: 'mn-futian', campus: 2, sign: [0.42, 0.44], near: [0.42, 0.39], en: 'Fu-Tian Building', zh: '福田樓', guide: { en: 'Doctor Su', zh: '蘇博士' } },
  { id: 'mn-daai', campus: 2, sign: [0.61, 0.40], near: [0.55, 0.21], en: 'Great Love Building', zh: '大愛樓', guide: { en: 'All your guides', zh: '所有嚮導' } },
];

export const FINAL = 6;

// Which places a course uses, by how many topics it has. The last stop is always the final challenge.
export const ROUTES = { 1: [0], 2: [0, 2], 3: [0, 2, 4], 4: [0, 1, 2, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };
export const placeOf = (world, r) => (r === 'final' ? FINAL : ROUTES[world.regions.length][r]);
