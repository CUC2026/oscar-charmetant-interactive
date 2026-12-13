// Everything the site can show as evidence. One list feeds the stop signs, the photo frames in the
// scene, the preview window and the Work page.
//
// To add a file later:
//   doc:    pages: ['files/mls-ia-1.webp', ...]   one image per page or slide (JPEG, PNG or WebP)
//           link:  'https://...'                  optional: the full file somewhere public (Google Drive, Notion...)
//   photos: photos: [{ src: 'photos/bcfc-1.webp', w, h, frame: 'photos/bcfc-1-f.webp', caption: '...' }, ...]
//           frame: a 3:2 version for the lit frame in the scene (photos without one only show in the preview)
//   status: 'ready' once there is something to show. Anything else stays hidden everywhere: no row, no button, no frame.
//   grid: true shows a photo set as pictures at the top of its group on the Work page
//
// kind:   doc | photos | link | site | soon
// format: page (portrait) | slides (16:9)
// stop:   id of the stop section it belongs to (shows a button on that sign); board: true puts a photo frame in the scene

export const GROUPS = [
  { id: 'photos', title: 'Photos' },
  { id: 'resume', title: 'Resume' },
  { id: 'ib', title: 'IB coursework' },
  { id: 'cases', title: 'Work projects' },
  { id: 'claude', title: 'Built with Claude' },
];

const ALL = [
  { id: 'resume', group: 'resume', kind: 'doc', format: 'page', title: 'Resume', detail: 'One page.', when: 'December 2026', lines: [], status: 'ready', pages: ['files/resume-1.webp'], link: '' },

  { id: 'sehs-ia', group: 'ib', kind: 'doc', format: 'page', title: 'Thigh circumference and vertical jump height', subject: 'SEHS HL internal assessment', when: 'October 2026', lines: ['s'], status: 'marked', pages: [], link: '' },
  { id: 'mls-ia', group: 'ib', kind: 'doc', format: 'page', title: 'MLS media rights case study', detail: 'Should MLS take its media rights back to the open market, or extend its Apple TV deal after 2029?', subject: 'Business Management HL research project', when: '2026', lines: ['b'], stop: 'mls', chip: 'Preview the project', status: 'marked', pages: [], link: '' },
  { id: 'maths-ia', group: 'ib', kind: 'doc', format: 'page', title: 'Referees’ added time exploration', detail: 'Does the score or the size of the crowd change how much time referees add? All 552 matches of the 2025–26 EFL Championship.', subject: 'Maths AI SL exploration', when: '2026', lines: ['b'], stop: 'added-time', chip: 'Preview the exploration', status: 'marked', pages: [], link: '' },
  { id: 'econ-ia', group: 'ib', kind: 'doc', format: 'page', title: 'The RBA’s November 2026 rate rise', subject: 'Economics HL commentary', when: 'December 2026', lines: ['b'], status: 'marked', pages: [], link: '' },
  { id: 'ee', group: 'ib', kind: 'doc', format: 'page', title: 'Language as a border in La Haine', detail: 'Does Mathieu Kassovitz’s La Haine present language as a social border between the banlieue and mainstream French society?', subject: 'Extended Essay, French B', when: '2027', lines: ['b'], status: 'marked', pages: [], link: '' },

  { id: 'ma-case', group: 'cases', kind: 'doc', format: 'slides', title: 'Company buyout case study', detail: 'Ten days taking a company buyout from start to finish, then presenting what I found.', subject: 'M&A placement at Gallagher Bassett', when: 'December 2026', lines: ['b'], stop: 'today', chip: 'Preview the deck', status: 'soon', pages: [], link: '' },
  { id: 'sugar-tax', group: 'cases', kind: 'doc', format: 'page', title: 'The UK sugar tax', detail: 'An economics commentary on the UK’s sugar excise tax.', subject: 'Economics commentary, written at work', lines: ['b'], status: 'soon', pages: [], link: '' },

  { id: 'bcfc-shoot', group: 'photos', kind: 'photos', title: 'First shoot for Brisbane City FC', when: '8 December 2026', lines: ['s', 'c'], stop: 'today', chip: 'See the photos', board: true, art: 'stadium', status: 'soon', photos: [], count: 3 },
  { id: 'captain-photo', group: 'photos', kind: 'photos', title: 'Football', detail: 'Every season since 2017.', when: '2017–2026', lines: ['s'], stop: 'captain', chip: 'See the photo', board: true, art: 'pitch', status: 'ready', photos: [{src: 'photos/captain-1.webp', w: 1350, h: 1800, frame: 'photos/captain-1-f.webp'}], count: 1 },
  { id: 'banette-photo', group: 'photos', kind: 'photos', title: 'Banette', detail: 'Baker’s assistant.', when: '2024–2025', lines: ['b'], stop: 'banette', chip: 'See the photo', board: true, art: 'road', status: 'ready', photos: [{src: 'photos/banette-1.webp', w: 1800, h: 1350, frame: 'photos/banette-1-f.webp'}], count: 1 },
  { id: 'marathon-photo', group: 'photos', kind: 'photos', title: 'Brisbane Marathon', detail: '42.2 km.', when: 'June 2026', lines: ['s'], stop: 'marathon', chip: 'See the photos', board: true, art: 'road', status: 'ready', photos: [{src: 'photos/marathon-1.webp', w: 1301, h: 1800, frame: 'photos/marathon-1-f.webp'}, {src: 'photos/marathon-2.webp', w: 1350, h: 1800, frame: 'photos/marathon-2-f.webp'}], count: 2 },
  { id: 'worldcup-photo', group: 'photos', kind: 'photos', title: 'World Cup 2026', detail: 'Supporting France.', when: '2026', lines: ['s'], stop: 'world-cup', chip: 'See the photos', board: true, art: 'skyline', status: 'ready', photos: [{src: 'photos/wc-boston.webp', w: 1800, h: 1013, frame: 'photos/wc-boston-f.webp'}, {src: 'photos/wc-tifo.webp', w: 1024, h: 768, frame: 'photos/wc-tifo-f.webp'}, {src: 'photos/wc-flag.webp', w: 1013, h: 1800, frame: 'photos/wc-flag-f.webp'}, {src: 'photos/wc-philadelphia.webp', w: 1350, h: 1800, frame: 'photos/wc-philadelphia-f.webp'}, {src: 'photos/wc-warmup.webp', w: 1800, h: 1350, frame: 'photos/wc-warmup-f.webp'}, {src: 'photos/wc-dallas.webp', w: 1350, h: 1800, frame: 'photos/wc-dallas-f.webp'}, {src: 'photos/wc-stands.webp', w: 1200, h: 1600}], count: 7 },
  { id: 'selected-photos', group: 'photos', kind: 'photos', title: 'Selected photos', detail: 'Street, travel and sport.', lines: ['c'], stop: 'brisbane-city', chip: 'See my photos', board: true, grid: true, art: 'skyline', status: 'ready', photos: [{src: 'photos/sel-skyline.webp', w: 2400, h: 920, frame: 'photos/sel-skyline-f.webp'}, {src: 'photos/sel-subway.webp', w: 1350, h: 1800, frame: 'photos/sel-subway-f.webp'}, {src: 'photos/sel-night-game.webp', w: 1800, h: 1350, frame: 'photos/sel-night-game-f.webp'}, {src: 'photos/sel-escalators.webp', w: 1800, h: 1350, frame: 'photos/sel-escalators-f.webp'}, {src: 'photos/sel-window.webp', w: 1800, h: 1366, frame: 'photos/sel-window-f.webp'}, {src: 'photos/sel-pan.webp', w: 1800, h: 1200, frame: 'photos/sel-pan-f.webp'}, {src: 'photos/sel-island.webp', w: 1800, h: 1350, frame: 'photos/sel-island-f.webp'}, {src: 'photos/sel-dune.webp', w: 1800, h: 1350, frame: 'photos/sel-dune-f.webp'}, {src: 'photos/sel-ski.webp', w: 1350, h: 1800}, {src: 'photos/sel-clock.webp', w: 1589, h: 1800}], count: 10 },
  { id: 'ig', group: 'photos', kind: 'link', title: '@oct_visuals', detail: 'My photo and video on Instagram.', lines: ['c'], href: 'https://www.instagram.com/oct_visuals/', status: 'ready' },

  { id: 'this-site', group: 'claude', kind: 'site', title: 'This site', detail: 'A night train through my years.', when: 'December 2026', lines: ['s', 'b', 'c'], status: 'ready' },
  { id: 'next-build', group: 'claude', kind: 'soon', title: 'Next build', lines: [], status: 'soon' },
];

export const ITEMS = ALL.filter(i => i.status === 'ready');
export const byId = (id) => ITEMS.find(i => i.id === id);
export const forStop = (stop) => ITEMS.filter(i => i.stop === stop);
