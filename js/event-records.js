import { EVENT_DEFINITIONS } from './countdown-data.js?v=1.0.1';

export const EVENT_KEY = 'ryadom:event-echoes:v1';
const empty = () => ({ version: 1, records: {} });
export const eventDate = (year, day) => new Date(year, day.month - 1, day.day, 0, 0, 0, 0);
export function starts(event, year) { return eventDate(year, event.days[0]); }
export function ends(event, year) {
  const d = eventDate(year, event.days.at(-1));
  d.setDate(d.getDate() + 1);
  return d;
}
export function eventActive(event, now = new Date()) {
  const y = now.getFullYear();
  return y >= event.firstYear && now >= starts(event, y) && now < ends(event, y);
}
export function isDayUnlocked(event, year, day, now = new Date()) {
  return Number.isInteger(year) && year >= event.firstYear && year <= now.getFullYear()
    && event.days.includes(day) && now >= eventDate(year, day);
}
export function recordKey(event, year) { return `${event.id}:${year}`; }
function parse(raw) {
  if (raw === null) return empty();
  const value = JSON.parse(raw);
  if (!value || value.version !== 1 || !value.records || typeof value.records !== 'object' || Array.isArray(value.records)) throw Error('記録を読み込めません');
  for (const record of Object.values(value.records)) {
    if (!record || typeof record.eventId !== 'string' || !Number.isInteger(record.year) ||
        !Array.isArray(record.opened) || record.opened.some(id=>typeof id!=='string') || (record.replies != null && (typeof record.replies !== 'object' || Array.isArray(record.replies) || Object.values(record.replies).some(v=>typeof v!=='string'))) || (record.giftOpened != null && typeof record.giftOpened !== 'boolean')) throw Error('記録を読み込めません');
  }
  return value;
}
let temporary = empty();
export function readEvents(storage = globalThis.localStorage) {
  try {
    const data = parse(storage.getItem(EVENT_KEY));
    // Keep session-only records after a write failure, without overwriting unreadable data.
    for (const [key, record] of Object.entries(temporary.records)) {
      if (!data.records[key]) data.records[key] = record;
      else data.records[key] = { ...data.records[key], ...record, opened: [...new Set([...data.records[key].opened, ...record.opened])] };
    }
    return { data, error: '' };
  } catch {
    return { data: temporary, error: '記録を読み込めません。既存の保存データには触れません。' };
  }
}
function mutate(event, year, day, now, storage, update = null) {
  const { data, error } = readEvents(storage);
  const key = recordKey(event, year);
  const record = data.records[key] || { eventId: event.id, year, opened: [], createdAt: now.toISOString() };
  const changed = !data.records[key] || (day && !record.opened.includes(day.id)) || Boolean(update);
  if (day && !record.opened.includes(day.id)) record.opened.push(day.id);
  if (update) update(record);
  data.records[key] = record;
  if (!changed && !error && !temporary.records[key]) return '';
  if (error) {
    temporary.records[key] = record;
    return error;
  }
  try {
    storage.setItem(EVENT_KEY, JSON.stringify(data));
    temporary = empty();
    return '';
  } catch {
    temporary.records[key] = record;
    return '保存できません。この画面では読めますが、再読み込み後に記録が残らない場合があります。';
  }
}
export function rememberEvent(event, year, now = new Date(), storage = globalThis.localStorage) {
  if (!isDayUnlocked(event, year, event.days[0], now)) return '';
  return mutate(event, year, null, now, storage);
}
export function rememberDay(event, year, day, now = new Date(), storage = globalThis.localStorage) {
  if (!isDayUnlocked(event, year, day, now)) return 'この日の言葉はまだ開けません。';
  return mutate(event, year, day, now, storage);
}
export function saveReply(event, year, day, value, now = new Date(), storage = globalThis.localStorage) {
  if (!isDayUnlocked(event,year,day,now)) return 'この日の言葉はまだ開けません。';
  const reply = String(value).trim().slice(0,3000);
  return mutate(event,year,day,now,storage,record=>{
    const replies = {...(record.replies || {})};
    if (reply) replies[day.id] = reply; else delete replies[day.id];
    record.replies = replies;
  });
}
export function openGift(event, year, day, now = new Date(), storage = globalThis.localStorage) {
  if (!day.giftPhoto || !isDayUnlocked(event,year,day,now)) return '贈り物はまだ開けません。';
  return mutate(event,year,day,now,storage,record=>{record.giftOpened = true;});
}
export function archiveEvents(now = new Date(), storage = globalThis.localStorage) {
  const { data, error } = readEvents(storage);
  const list = [];
  for (const event of EVENT_DEFINITIONS) {
    const currentYear = now.getFullYear();
    const records = Object.values(data.records).filter(r => r.eventId === event.id && r.year >= event.firstYear &&
      r.year <= currentYear && isDayUnlocked(event,r.year,event.days[0],now));
    const years = new Set(records.map(r => r.year));
    // Archive still allows collection when the user missed the whole current season.
    if (isDayUnlocked(event,currentYear,event.days[0],now)) years.add(currentYear);
    for (const year of years) {
      const record = data.records[recordKey(event,year)];
      list.push({ event, year, opened: event.days.filter(d => record?.opened.includes(d.id) && isDayUnlocked(event,year,d,now)).length, replies: event.days.filter(d=>record?.replies?.[d.id] && isDayUnlocked(event,year,d,now)).length });
    }
  }
  list.sort((a,b) => starts(b.event,b.year) - starts(a.event,a.year));
  return { list, error };
}
