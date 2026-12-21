import { EVENT_DEFINITIONS } from './countdown-data.js?v=1.0.1';
import { eventActive, isDayUnlocked, rememberEvent, rememberDay, saveReply, openGift, readEvents, recordKey, archiveEvents } from './event-records.js?v=1.0.1';
import { personalizeText } from './personalization.js?v=1.9.6';

const dialog = document.getElementById('countdown-dialog');
const button = document.getElementById('countdown-open');
const $ = id => document.getElementById(id);
let currentEvent = null, currentYear = null, currentDay = null;
let player = null, playGeneration = 0, ducked = false, returnFocus = null;
let giftRequest = 0;
let giftMeaningNode = null, cancelGiftCoda = null;
const announce = () => window.dispatchEvent(new CustomEvent('ryadom:event-record-change'));
const element = (tag, cls, value) => {
  const node = document.createElement(tag); if (cls) node.className = cls; if (value) node.textContent = value; return node;
};
const dayLabel = d => `${d.month}月${d.day}日`;
const homeEvent = () => EVENT_DEFINITIONS.find(e => eventActive(e));
let lastDate = '';
function refreshHome() {
  const now = new Date(), active = homeEvent();
  button.hidden = !active;
  if (active) {
    const today = active.days.find(d => d.month === now.getMonth()+1 && d.day === now.getDate());
    $('countdown-home-label').textContent = today?.label || active.subtitle;
  }
  const date = now.toDateString();
  if (date !== lastDate) {
    lastDate = date;
    if (active) rememberEvent(active, now.getFullYear(), now);
    if (dialog.open && !currentDay) renderCalendar();
    announce();
  }
}
function setDucking(active) {
  if (ducked === active) return;
  ducked = active;
  window.dispatchEvent(new CustomEvent('ryadom:event-voice', { detail: { active } }));
}
function stopPlayer() {
  playGeneration++;
  if (player) {
    const old = player; player = null;
    old.pause(); old.removeAttribute('src'); old.load();
  }
  setDucking(false);
}
function status(value = '') { $('countdown-audio-status').textContent = value; }
function showStorageError(value = '') { $('countdown-save-status').textContent = value; }
function format(s) {
  const t = Math.max(0, Math.floor(Number(s) || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2,'0')}`;
}
function syncPlayer() {
  const duration = Number.isFinite(player?.duration) ? player.duration : 0;
  $('countdown-seek').disabled = !duration;
  $('countdown-seek').max = duration;
  $('countdown-seek').value = duration ? player.currentTime : 0;
  $('countdown-time').textContent = `${format(player?.currentTime)} / ${format(duration)}`;
  $('countdown-play').textContent = player && !player.paused ? '一時停止' : '音声を再生';
  if (currentDay?.giftPhoto && !record()?.giftOpened) $('countdown-gift').hidden = Boolean(player && !player.paused);
}
function record() {
  return currentEvent ? readEvents().data.records[recordKey(currentEvent,currentYear)] : null;
}
// The Christmas Day gift has a personal note, shown only after the photo is revealed.
const giftMeaning = {
  title: 'この贈り物に込めた想い',
  items: [
    ['藍色の木箱', '「君が大切なものを、誰にも邪魔されずにしまっておける場所を贈りたかったんだ。夜の静けさみたいに、落ち着ける小さな居場所をね。」'],
    ['銀細工', '「冬の夜、雪に反射する淡い光を思い浮かべて選んだんだ。外は冷たくても、君の手元には温かなものが残っていてほしくてさ。」'],
    ['オルゴール', '「音は鳴り終われば消えてしまうけど、心に残った旋律は、何年経っても思い出せるでしょ。俺たちが過ごした時間も、そんなふうに君の中に残ってくれたら嬉しいな。」'],
    ['白熊とカワウソのキーホルダー', '「強そうな白熊と、小さなカワウソ。どちらかが一方的に守るんじゃなくて、お互いが安心できる場所になれたらいいなって。キーホルダーにしたのは、君がどこへ行くときも、好きなように連れていけるようにね。」'],
    ['蓋の内側の刻印', '「『この温もりが、いつまでも残りますように』って意味だよ。これが、この贈り物に込めた一番の願いなんだ。」', 'Пусть тепло останется.']
  ],
  lead: '「……それから、もうひとつ。」',
  coda: [
    '「君がこの箱を開けるたびに、俺のことを思い出してくれたら……なんてね。」',
    '「ふふっ。忘れられたくないっていう、俺のちょっとしたわがままも入ってるんだよ。」'
  ]
};
function clearGiftMeaning() {
  cancelGiftCoda?.();
  cancelGiftCoda = null;
  giftMeaningNode?.remove();
  giftMeaningNode = null;
}
function showGiftMeaning(day) {
  clearGiftMeaning();
  if (currentEvent?.id !== 'christmas-countdown' || day.id !== '25') return;
  const note = giftMeaningNode = element('section','countdown-gift-meaning');
  note.setAttribute('lang','ja');
  note.append(element('h4','gift-meaning-title',giftMeaning.title));
  for (const [name, text, inscription] of giftMeaning.items) {
    const part = element('section','gift-meaning-part');
    part.append(element('h5','gift-meaning-name',name));
    if (inscription) {
      const ru = element('p','gift-inscription',inscription);
      ru.lang = 'ru'; part.append(ru);
    }
    part.append(element('p','gift-meaning-text',text));
    note.append(part);
  }
  const coda = element('div','gift-coda');
  const lead = element('p','gift-coda-lead',giftMeaning.lead);
  const lines = giftMeaning.coda.map(text => {
    const p = element('p','gift-coda-line',text); p.hidden = true; return p;
  });
  coda.setAttribute('aria-live','polite');
  coda.append(lead,...lines);
  note.append(coda);
  $('countdown-gift-reveal').append(note);

  // A reading cue, not a timer starting at gift open. Wait until the lead, then
  // the first new line, is in view, so the final two lines do not appear offscreen.
  const scroll = $('countdown-scroll');
  const anchors = [lead,lines[0]], delays = [1400,1600];
  let step = 0, timer = null, stopped = false;
  function clearTimer() { if (timer !== null) { clearTimeout(timer); timer = null; } }
  function inView(node) {
    if (document.hidden || !dialog.open || currentDay !== day || !node.isConnected) return false;
    const r = node.getBoundingClientRect(), viewport = scroll.getBoundingClientRect();
    const visible = Math.max(0, Math.min(r.bottom,viewport.bottom) - Math.max(r.top,viewport.top));
    return r.height > 0 && visible >= Math.min(r.height,viewport.height) * .85;
  }
  function stop() {
    stopped = true; clearTimer();
    scroll.removeEventListener('scroll',check);
    window.removeEventListener('resize',check);
    document.removeEventListener('visibilitychange',check);
  }
  function check() {
    if (stopped || step >= lines.length) return;
    if (!inView(anchors[step])) { clearTimer(); return; }
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      if (stopped || !inView(anchors[step])) return;
      const line = lines[step++];
      line.hidden = false;
      line.classList.add('coda-arrive');
      if (step >= lines.length) stop(); else check();
    },delays[step]);
  }
  cancelGiftCoda = stop;
  scroll.addEventListener('scroll',check,{passive:true});
  window.addEventListener('resize',check);
  document.addEventListener('visibilitychange',check);
  check();
}
function renderGift(animate = false) {
  clearGiftMeaning();
  const day = currentDay, section = $('countdown-gift'), photo = $('countdown-gift-photo');
  section.hidden = !day?.giftPhoto;
  if (!day?.giftPhoto) { photo.hidden = true; photo.removeAttribute('src'); return; }
  const opened = Boolean(record()?.giftOpened);
  const giftButton = $('countdown-gift-open');
  giftButton.classList.remove('is-unwrapping'); giftButton.disabled = false;
  giftButton.hidden = opened;
  $('countdown-gift-reveal').hidden = !opened;
  if (!opened) {
    photo.hidden = true; photo.removeAttribute('src'); $('countdown-gift-status').textContent = ''; return;
  }
  const request = ++giftRequest;
  photo.hidden = true; photo.removeAttribute('src');
  $('countdown-gift-status').textContent = '写真を読み込み中…';
  const pending = new Image();
  pending.onload = () => {
    if (request !== giftRequest || currentDay !== day) return;
    photo.src = day.giftPhoto; photo.hidden = false; $('countdown-gift-status').textContent = '';
    showGiftMeaning(day);
  };
  pending.onerror = () => {
    if (request !== giftRequest || currentDay !== day) return;
    $('countdown-gift-status').textContent = '贈り物の写真は準備中。追加後に表示されます。';
  };
  pending.src = day.giftPhoto;
  const reveal = $('countdown-gift-reveal');
  reveal.classList.toggle('gift-unwrapped',animate);
}
function showReply() {
  $('countdown-reply-text').value = record()?.replies?.[currentDay.id] || '';
  $('countdown-reply-status').textContent = '';
}
function renderCalendar() {
  if (!currentEvent) return;
  stopPlayer(); giftRequest++; clearGiftMeaning(); currentDay = null;
  $('countdown-list').hidden = false; $('countdown-story').hidden = true;
  $('countdown-title').textContent = currentEvent.title; $('countdown-subtitle').textContent = currentEvent.subtitle;
  $('countdown-year').textContent = `${currentYear}年 · ${currentEvent.days[0].month}/${currentEvent.days[0].day}–${currentEvent.days.at(-1).day}`;
  const { data, error } = readEvents();
  const opened = data.records[recordKey(currentEvent, currentYear)]?.opened || [];
  const now = new Date(); let count = 0;
  const cards = currentEvent.days.map(day => {
    const unlocked = isDayUnlocked(currentEvent,currentYear,day,now);
    const read = unlocked && opened.includes(day.id);
    if (read) count++;
    const card = element('button','countdown-day'); card.type = 'button'; card.disabled = !unlocked;
    card.dataset.countdownDay = day.id;
    card.classList.toggle('is-opened',read); card.classList.toggle('is-special',!!day.special);
    card.classList.toggle('is-today', unlocked && now.getFullYear() === currentYear && now.getMonth()+1 === day.month && now.getDate() === day.day);
    card.append(element('small','countdown-day-date',dayLabel(day)),element('strong','countdown-day-number',String(day.day)),element('span','countdown-day-label',day.label),element('small','countdown-day-status',read?'開封済み':unlocked?day.theme||'開ける':'まだ先の言葉'));
    card.setAttribute('aria-label',`${dayLabel(day)} ${day.label} ${read?'開封済み':unlocked?'開ける':'ロック中'}`);
    card.addEventListener('click',()=>openDay(day)); return card;
  });
  $('countdown-grid').replaceChildren(...cards);
  $('countdown-progress').textContent = `${count} / ${currentEvent.days.length} 開封`;
  if (error) showStorageError(error);
}
function openDay(day) {
  if (!currentEvent || !isDayUnlocked(currentEvent,currentYear,day)) return;
  stopPlayer(); giftRequest++; clearGiftMeaning(); currentDay = day;
  const error = rememberDay(currentEvent,currentYear,day);
  showStorageError(error); announce();
  $('countdown-list').hidden = true; $('countdown-story').hidden = false;
  $('countdown-day-title').textContent = `${dayLabel(day)}｜${day.theme || day.label}`;
  $('countdown-day-theme').textContent = day.title || '';
  $('countdown-japanese').textContent = day.ja ? personalizeText(day.ja) : '日本語字幕は準備中。';
  $('countdown-original').textContent = day.ru ? personalizeText(day.ru) : '';
  $('countdown-original-details').hidden = !day.ru;
  $('countdown-original-details').open = false;
  $('countdown-play').disabled = !day.audio; $('countdown-restart').disabled = !day.audio;
  status(day.audio ? '' : '音声は準備中。'); syncPlayer();
  showReply(); renderGift();
  $('countdown-scroll').scrollTop = 0;
  $('countdown-day-title').focus({preventScroll:true});
}
function busy(archive) {
  if (document.hidden || document.body.classList.contains('splash-active') ||
      document.getElementById('app')?.classList.contains('is-quiet')) return true;
  return [...document.querySelectorAll('dialog[open]')].some(d => d !== dialog && !(archive && d.id === 'notebook-dialog'));
}
function openEvent(event,year,archive = false) {
  if (!event || dialog.open || busy(archive) || !isDayUnlocked(event,year,event.days[0])) return false;
  if (!archive && !eventActive(event)) return false;
  returnFocus = document.activeElement;
  currentEvent = event; currentYear = year; currentDay = null;
  showStorageError(rememberEvent(event,year));
  renderCalendar();
  dialog.showModal();
  $('countdown-scroll').scrollTop = 0;
  $('countdown-close').focus({preventScroll:true});
  return true;
}
function closeEvent() {
  const key = currentEvent ? recordKey(currentEvent,currentYear) : '';
  stopPlayer(); giftRequest++; clearGiftMeaning(); currentDay = null; currentEvent = null;
  if (dialog.open) dialog.close();
  announce();
  const replacement = [...document.querySelectorAll('[data-echoes-record]')].find(el=>el.dataset.echoesRecord===key);
  const focus = returnFocus?.isConnected ? returnFocus : replacement || document.querySelector('[data-notebook-tab="echoes"]');
  focus?.focus({preventScroll:true}); returnFocus = null;
}
function createPlayer(day) {
  const audio = new Audio(day.audio);
  audio.preload = 'metadata'; audio.playsInline = true; audio.volume = 1;
  player = audio;
  for (const event of ['loadedmetadata','durationchange','timeupdate','seeked','play','pause','ended']) {
    audio.addEventListener(event,() => {
      if (player !== audio) return;
      if (event === 'play' && !audio.paused) {
        if (!dialog.open || document.hidden) { audio.pause(); return; }
        setDucking(true);
      }
      syncPlayer();
      if (event === 'ended' && audio.ended) { setDucking(false); status('再生終了'); }
      else if (event === 'pause' && audio.paused && !audio.ended) { setDucking(false); if (audio.currentTime > 0) status('一時停止'); }
    });
  }
  audio.addEventListener('error', () => {
    if (player !== audio) return;
    audio.pause(); setDucking(false); status('音声が未追加、または読み込めません。'); syncPlayer();
  });
  return audio;
}
async function play(restart = false) {
  if (!dialog.open || !currentDay?.audio || document.hidden || !isDayUnlocked(currentEvent,currentYear,currentDay)) return;
  if (!restart && player && !player.paused) {
    playGeneration++; player.pause(); setDucking(false); status('一時停止'); syncPlayer(); return;
  }
  const audio = player?.error ? (stopPlayer(), createPlayer(currentDay)) : player || createPlayer(currentDay);
  if (restart || audio.ended) { try { audio.currentTime = 0; } catch {} }
  const generation = ++playGeneration;
  setDucking(true); status('読み込み中…');
  try {
    await audio.play();
    if (generation !== playGeneration || player !== audio || !dialog.open || document.hidden) {
      if (player !== audio || !dialog.open || document.hidden) audio.pause();
      return;
    }
    status('再生中'); syncPlayer();
  } catch(error) {
    if (generation !== playGeneration || player !== audio) return;
    setDucking(false);
    status(error?.name === 'NotAllowedError' ? '再生が許可されませんでした。もう一度押してください。' :
      error?.name === 'AbortError' ? '一時停止' : '音声が未追加、または読み込めません。');
    syncPlayer();
  }
}

$('countdown-reply-save').addEventListener('click',()=>{
  if (!dialog.open || !currentDay) return;
  const error = saveReply(currentEvent,currentYear,currentDay,$('countdown-reply-text').value);
  $('countdown-reply-status').textContent = error || ($('countdown-reply-text').value.trim() ? '返事を残したよ。' : '返事を削除しました。');
  showStorageError(error); announce();
});
$('countdown-reply-text').addEventListener('input',()=>{$('countdown-reply-status').textContent='';});
$('countdown-gift-open').addEventListener('click',()=>{
  if (!dialog.open || !currentDay?.giftPhoto || (player && !player.paused)) return;
  const error = openGift(currentEvent,currentYear,currentDay);
  showStorageError(error); announce();
  const giftButton = $('countdown-gift-open'), day = currentDay, request = ++giftRequest;
  giftButton.disabled = true;
  const finish = () => {
    if (!dialog.open || currentDay !== day || request !== giftRequest) return;
    renderGift(true);
    $('countdown-gift-reveal').setAttribute('tabindex','-1');
    $('countdown-gift-reveal').focus({preventScroll:true});
  };
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) finish();
  else {
    giftButton.classList.add('is-unwrapping');
    setTimeout(finish, 420);
  }
});
button.addEventListener('click',()=>openEvent(homeEvent(),new Date().getFullYear()));
$('countdown-close').addEventListener('click',closeEvent);
$('countdown-back').addEventListener('click',()=>{
  const id = currentDay?.id; renderCalendar(); $('countdown-scroll').scrollTop = 0;
  [...$('countdown-grid').children].find(b=>b.dataset.countdownDay === id)?.focus({preventScroll:true});
});
$('countdown-play').addEventListener('click',()=>play());
$('countdown-restart').addEventListener('click',()=>play(true));
$('countdown-seek').addEventListener('input', e=>{
  if (player && Number.isFinite(player.duration)) { player.currentTime = Number(e.target.value); syncPlayer(); }
});
dialog.addEventListener('cancel',e=>{ e.preventDefault(); closeEvent(); });
dialog.addEventListener('close',()=>{ if (currentEvent) closeEvent(); });
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && player) { playGeneration++; player.pause(); setDucking(false); status('一時停止'); syncPlayer(); }
  else refreshHome();
});
window.addEventListener('pagehide',()=>{ if (dialog.open) closeEvent(); });
window.addEventListener('ryadom:room-change',()=>{ if (dialog.open) closeEvent(); refreshHome(); });
window.addEventListener('storage',()=>{ if (dialog.open && !currentDay) renderCalendar(); announce(); });
setInterval(refreshHome, 15000);
refreshHome();

export function renderEventArchive(container, animate = false) {
  // Preserve the scroll position on passive updates; entering the tab starts at the top.
  const previousScroll = animate ? 0 : container.firstElementChild?.scrollTop || 0;
  const page = element('article','notebook-entry echoes-page');
  const intro = element('header','echoes-intro');
  if (animate) intro.classList.add('echoes-enter');
  const phrase = element('p','echoes-phrase','Тепло, которое остаётся.'); phrase.lang = 'ru';
  const signature = element('p','echoes-signature','Алек'); signature.lang = 'ru';
  intro.append(phrase,signature); page.append(intro);
  const { list, error } = archiveEvents();
  if (error) page.append(element('p','echoes-status',error));
  if (!list.length) page.append(element('p','echoes-empty','まだ残されたイベントはありません。'));
  else {
    const group = element('div','echoes-list');
    for (const {event,year,opened,replies} of list) {
      const entry = element('button','echoes-event'); entry.type='button'; entry.dataset.echoesRecord = recordKey(event,year);
      const name = element('strong','echoes-event-title',event.title); name.lang='ru';
      const details = element('span','echoes-event-details',`${year}年 · ${event.days[0].month}/${event.days[0].day}–${event.days.at(-1).month}/${event.days.at(-1).day}`);
      const progress = element('small','echoes-event-progress',`${opened} / ${event.days.length} 開封 · 返事 ${replies}`);
      const arrow = element('span','echoes-arrow','›'); arrow.setAttribute('aria-hidden','true');
      entry.append(name,details,progress,arrow);
      entry.addEventListener('click',()=>openEvent(event,year,true));
      group.append(entry);
    }
    page.append(group);
  }
  container.replaceChildren(page); page.scrollTop = previousScroll;
}
