const VERSION = 'ryadom-v1.11.7-adopted-countdown-subtitles';
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css?v=1.11.1',
  './css/cycle-tracker.css?v=1.6.0',
  './css/style-v050.css?v=1.11.1',
  './css/notebook.css?v=1.2.0',
  './css/countdown.css?v=1.0.0',
  './css/splash.css?v=1.0.3',
  './manifest.webmanifest',
  './js/splash.js?v=1.0.0',
  './js/app.js?v=1.11.2',
  './js/notebook.js?v=1.2.1',
  './js/countdown.js?v=1.0.1',
  './js/countdown-data.js?v=1.0.1',
  './js/event-records.js?v=1.0.1',
  './js/config.js?v=1.9.6',
  './js/personalization.js?v=1.9.6',
  './js/ambient-audio.js?v=1.10.4',
  './js/ryadom-activity.js?v=1.1.0',
  './js/sanctum-mode.js?v=1.0.0',
  './js/db.js?v=0.9.0',
  './js/migration.js',
  './js/dialogue-engine.js?v=1.1.0',
  './js/typewriter.js',
  './js/reasoning.js',
  './js/ryadom-intelligence.js?v=1.0.3',
  './js/time-context.js?v=1.1.0',
  './js/bedroom-mode.js?v=1.2.0',
  './js/symptom-advisor.js?v=1.4.0',
  './js/emotional-support.js?v=1.9.6',
  './js/clinical-triage.js',
  './js/knowledge-service.js',
  './js/medical-service.js',
  './js/memory-service.js',
  './js/profile-service.js',
  './js/weather-service.js?v=1.1.0',
  './js/templates.js?v=0.9.0',
  './js/panels.js?v=1.9.6',
  './js/cycle-panel.js?v=1.9.6',
  './js/menstrual-service.js?v=1.9.6',
  './js/backup-service.js?v=0.9.0',
  './js/fflate.js',
  './json/dialogues.json',
  './json/drugs.json',
  './json/otc-products.json',
  './json/conditions.json',
  './json/interactions.json',
  './assets/alek/alek-home.jpg',
  './assets/alek/alek-bed.jpg',
  './assets/alek/alek-work.jpg',
  './assets/alek/alek-asleep.jpg',
  './assets/alek/alek-shower.jpg',
  './assets/alek/alek-ryadom.jpg',
  './assets/backgrounds/living.jpg',
  './assets/backgrounds/bedroom.jpg',
  './assets/backgrounds/sanctum.jpg',
  './assets/alek/alek-sanctum.jpg',
  './assets/fonts/Pacifico-Regular.ttf',
  './assets/icons/icon.jpg',
  './assets/icons/otter-a.png',
  './assets/icons/otter-b.png',
  './assets/icons/otter-c.png'
  ,'./assets/splash-wisteria.png'
  ,'./voice/Alek.1.mp3'
  ,'./voice/Alek.2.mp3'
  ,'./voice/Alek.3.mp3'
  ,'./voice/Alek.4.mp3'
  ,'./voice/Alek.5.mp3'
  ,'./voice/Alek.6.mp3'
  ,'./voice/Alek.7.mp3'
  ,'./voice/Alek.8.mp3'
  ,'./voice/Alek.9.mp3'
  ,'./voice/Alek.10.mp3'
  ,'./voice/Alek.11.mp3'
  ,'./voice/alek_bed_line_02.mp3'
  ,'./voice/alek_bed_line_04.mp3'
  ,'./voice/alek_bed_line_06.mp3'
  ,'./music/elmenreich_tsumugiuta.mp3'
  ,'./music/gluck_seireinoodori.mp3'
  ,'./music/grieg_solveigssong.mp3'
  ,'./music/schumann_morinoiriguchi.mp3'
  ,'./music/straussII_annenpolka.mp3'
  ,'./music/veldy_hanakarahanahe.mp3'
  ,'./music/violin_solo.mp3'
  ,'./music/monastery.mp3'
  ,'./music/fugueg.mp3'
  ,'./music/ravel_pavane.mp3'
  ,'./sound/bathtub.mp3'
  ,'./sound/doubleclick.mp3'
  ,'./sound/heartbeat.mp3'
  ,'./sound/keyboard.mp3'
  ,'./sound/paper.mp3'
  ,'./sound/phone.mp3'
  ,'./sound/printer.mp3'
  ,'./sound/shower.mp3'
  ,'./sound/vibe.mp3'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => Promise.all(APP_SHELL.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('ryadom-') && key !== VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isKnowledgeRequest(request) {
  const url = new URL(request.url);
  return url.pathname.includes('/json/');
}

function isVoiceRequest(request) {
  const url = new URL(request.url);
  return url.pathname.includes('/voice/') || url.pathname.includes('/Voice/');
}

function isCodeRequest(request) {
  const url = new URL(request.url);
  return url.origin === self.location.origin && /\.(?:html|css|js|webmanifest)$/.test(url.pathname);
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(VERSION);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return await caches.match(request) || (request.mode === 'navigate' ? caches.match('./index.html') : Response.error());
  }
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' || isCodeRequest(event.request) || isKnowledgeRequest(event.request) || isVoiceRequest(event.request) || new URL(event.request.url).pathname.includes('/assets/events/')) {
    event.respondWith(networkFirst(event.request));
    return;
  }
  event.respondWith(
    caches.match(event.request).then(cached => cached || networkFirst(event.request))
  );
});
