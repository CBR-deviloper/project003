// База данных аккаунтов. Три режима (BACKEND):
//  'supabase' — общая база в Supabase (server/supabase.sql). Родитель видит ребёнка со своего телефона.
//  'local'    — всё хранится прямо в телефоне (localStorage), без интернета.
//  'google'   — прежний вариант: Google Диск через Apps Script (server/Code.gs).
// Аккаунты детей хранятся по почте, родитель находит детей по «почте родителя».

const BACKEND = 'supabase';
const LOCAL_MODE = BACKEND === 'local';

const SUPABASE_URL = 'https://ckascaitymlcqwnczedf.supabase.co';
const SUPABASE_KEY = 'sb_publishable_qxUKkqTOfB3djgbUuSHiyg_x1i5tppx'; // публичный ключ, его можно держать в приложении

const CLOUD_URL = 'https://script.google.com/macros/s/AKfycbw5nFgiJNFrAxmXmdYH2mgsjrUHc_UwRSO1-T5JJCeSO0qVzNoDYdq4XvrUulerWd_-/exec';
const CLOUD_TOKEN = 'QWERTYUIOPASDFGHJKLZXCVBNM';
const SESSION_KEY = 'grosh-session';

let session = null; // { email, token } — кто сейчас вошёл как ребёнок
let cloudReady = false; // пока не загрузили данные из облака, ничего не отправляем
let pendingSave = null; // { timer, saved, session }

const GET_LIMIT = 6500; // максимум длины закодированных данных для запроса через GET/<script>
const REQUEST_TIMEOUT = 20000;

// Три независимых пути до сервера. Если один заблокирован (CORS, редирект Google, WebView), работает другой.
const TRANSPORTS = {
  POST: async (body) => parseReply(await fetchText(CLOUD_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body })),
  GET: async (body) => parseReply(await fetchText(CLOUD_URL + '?d=' + encodeURIComponent(body), { method: 'GET' })),
  JSONP: (body) => jsonpRequest(body),
};

async function fetchText(url, options) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT) : null;
  try {
    const response = await fetch(url, { ...options, redirect: 'follow', signal: controller ? controller.signal : undefined });
    return { status: response.status, text: await response.text() };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseReply({ status, text }) {
  try {
    const value = JSON.parse(String(text).replace(/^\uFEFF/, '').trim());
    if (value && typeof value === 'object') return value;
  } catch {
    // не JSON — ниже
  }
  // Сервер ответил не JSON (страница входа Google, запрос доступа, ошибка и т.п.).
  const plain = String(text).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return { error: 'bad_response', detail: 'HTTP ' + status + ': ' + plain.slice(0, 160) };
}

function jsonpRequest(body) {
  return new Promise((resolve) => {
    const name = 'groshCb' + Date.now() + Math.floor(Math.random() * 100000);
    const script = document.createElement('script');
    const done = (value) => {
      clearTimeout(timer);
      delete window[name];
      script.remove();
      resolve(value);
    };
    const timer = setTimeout(() => done({ error: 'network', detail: 'таймаут' }), REQUEST_TIMEOUT);
    window[name] = (value) => done(value && typeof value === 'object' ? value : { error: 'bad_response', detail: 'пустой ответ' });
    script.onerror = () => done({ error: 'network', detail: 'скрипт не загрузился (Google вернул не скрипт: нужен доступ «Все»)' });
    script.src = CLOUD_URL + '?callback=' + name + '&d=' + encodeURIComponent(body);
    document.head.appendChild(script);
  });
}

async function runTransport(name, body) {
  if (name !== 'POST' && encodeURIComponent(body).length > GET_LIMIT) {
    return { error: 'network', detail: 'данные слишком большие для ' + name };
  }
  try {
    return await TRANSPORTS[name](body);
  } catch (error) {
    return { error: 'network', detail: String((error && error.message) || error) };
  }
}

// Настоящий ответ сервера (даже с ошибкой вроде bad_password) — не повод пробовать другой путь.
const isTransportFailure = (result) => result.error === 'network' || result.error === 'bad_response';


/* ---------- локальная база в телефоне (повторяет server/Code.gs) ---------- */

const LOCAL_DB_KEY = 'grosh-db-v1';
const LOCAL_EMAIL = /^\S+@\S+\.\S+$/;

const localNorm = (email) => String(email || '').trim().toLowerCase();

function localRandom() {
  try {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return String(Math.random()).slice(2) + Date.now().toString(16);
  }
}

async function localHash(salt, password) {
  const text = salt + password;
  try {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Нет crypto.subtle (не защищённый контекст): простой запасной хеш.
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return 'x' + (h >>> 0).toString(16);
  }
}

function localReadDb() {
  try {
    const db = JSON.parse(readStorage(LOCAL_DB_KEY));
    if (db && typeof db === 'object') {
      db.users = db.users || {};
      return db;
    }
  } catch {
    // пустая или повреждённая база — создаём новую
  }
  return { users: {} };
}

function localWriteDb(db) {
  writeStorage(LOCAL_DB_KEY, JSON.stringify(db));
}

function localProfile(user) {
  return { name: user.name, age: user.age, email: user.email, parentEmail: user.parentEmail };
}

function localChildView(user) {
  const s = user.state || {};
  return {
    email: user.email,
    name: user.name,
    age: user.age,
    state: {
      cash: s.cash || 0,
      coins: s.coins || 0,
      deposits: s.deposits || [],
      investments: s.investments || {},
      tokens: s.tokens || { USDT: 0, TON: 0 },
      staked: s.staked || { USDT: 0, TON: 0 },
      tonPrice: s.tonPrice || 0,
      goal: s.goal || null,
      operations: (s.operations || []).slice(0, 5),
      requests: s.requests || [],
      parent: s.parent || { limit: 2000, approvalRequired: true },
    },
  };
}

function localAuth(db, d) {
  const user = db.users[localNorm(d.email)];
  return user && (user.sessions || []).indexOf(d.session) >= 0 ? user : null;
}

const LOCAL_ACTIONS = {
  async ping(db) {
    return [{ ok: true, users: Object.keys(db.users).length, time: new Date().toISOString() }];
  },

  async register(db, d) {
    const email = localNorm(d.email);
    const parentEmail = localNorm(d.parentEmail);
    if (!LOCAL_EMAIL.test(email) || !LOCAL_EMAIL.test(parentEmail)) return [{ error: 'bad_email' }];
    if (email === parentEmail) return [{ error: 'same_email' }];
    if (String(d.password || '').length < 6) return [{ error: 'weak_password' }];
    if (db.users[email]) return [{ error: 'exists' }];

    const salt = localRandom();
    const session = localRandom() + localRandom();
    db.users[email] = {
      name: String(d.name || '').slice(0, 60),
      age: Number(d.age) || 0,
      email,
      parentEmail,
      salt,
      hash: await localHash(salt, String(d.password)),
      sessions: [session],
      state: d.state || {},
      createdAt: new Date().toISOString(),
    };
    return [{ ok: true, session }, true];
  },

  async login(db, d) {
    const user = db.users[localNorm(d.email)];
    if (!user) return [{ error: 'no_user' }];
    if (!user.salt || (await localHash(user.salt, String(d.password || ''))) !== user.hash) return [{ error: 'bad_password' }];
    const session = localRandom() + localRandom();
    user.sessions = (user.sessions || []).concat(session).slice(-5);
    return [{ ok: true, session, profile: localProfile(user), state: user.state }, true];
  },

  async load(db, d) {
    const user = localAuth(db, d);
    if (!user) return [{ error: 'bad_session' }];
    return [{ ok: true, profile: localProfile(user), state: user.state }];
  },

  async save(db, d) {
    const user = localAuth(db, d);
    if (!user) return [{ error: 'bad_session' }];
    if (!d.state || typeof d.state !== 'object') return [{ error: 'bad_request' }];
    const parent = user.state && user.state.parent;
    user.state = d.state;
    if (parent) user.state.parent = parent;
    return [{ ok: true, parent: user.state.parent }, true];
  },

  async parentLogin(db, d) {
    const parentEmail = localNorm(d.parentEmail);
    const children = Object.values(db.users)
      .filter((user) => user && localNorm(user.parentEmail) === parentEmail)
      .map(localChildView);
    if (!children.length) return [{ error: 'no_parent' }];
    return [{ ok: true, children }];
  },

  async parentUpdate(db, d) {
    const user = db.users[localNorm(d.childEmail)];
    if (!user || localNorm(user.parentEmail) !== localNorm(d.parentEmail)) return [{ error: 'forbidden' }];
    const limit = Math.max(500, Math.min(100000, Math.round(Number(d.parent && d.parent.limit) || 2000)));
    user.state = user.state || {};
    user.state.parent = { limit, approvalRequired: !!(d.parent && d.parent.approvalRequired) };
    return [{ ok: true, parent: user.state.parent }, true];
  },
};

async function localCall(action, payload) {
  const handler = LOCAL_ACTIONS[action];
  if (!handler) return { error: 'bad_action' };
  try {
    const db = localReadDb();
    const [result, changed] = await handler(db, payload);
    if (changed) localWriteDb(db);
    return result;
  } catch (error) {
    return { error: 'server', detail: String((error && error.message) || error) };
  }
}

/* ---------- Supabase: одна функция grosh() в базе, таблица закрыта ---------- */

async function supabaseCall(action, payload) {
  const headers = { 'Content-Type': 'application/json', apikey: SUPABASE_KEY };
  if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + SUPABASE_KEY; // старый формат ключа
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { status, text } = await fetchText(SUPABASE_URL + '/rest/v1/rpc/grosh', {
        method: 'POST',
        headers,
        body: JSON.stringify({ p_action: action, d: payload }),
      });
      let value = null;
      try {
        value = JSON.parse(text);
      } catch {
        // не JSON — ниже
      }
      if (value && typeof value === 'object' && !value.code && !value.message) return value;
      const detail = value && (value.message || value.hint) ? value.message || value.hint : text.slice(0, 160);
      return { error: 'server', detail: 'HTTP ' + status + ': ' + detail };
    } catch (error) {
      if (attempt === 1) return { error: 'network', detail: String((error && error.message) || error) };
      await new Promise((resolve) => setTimeout(resolve, 800)); // повтор после обрыва связи
    }
  }
}

// Один запрос к серверу. Всегда возвращает объект: либо ответ, либо { error }.
async function cloudCall(action, payload = {}) {
  if (BACKEND === 'supabase') return supabaseCall(action, { ...payload });
  if (LOCAL_MODE) return localCall(action, payload);
  const body = JSON.stringify({ token: CLOUD_TOKEN, action, ...payload });
  const failures = [];
  const route = ['POST', 'GET', 'JSONP', 'GET']; // последний GET — повтор после «холодного старта» Apps Script

  for (let i = 0; i < route.length; i++) {
    if (i === route.length - 1) await new Promise((resolve) => setTimeout(resolve, 800));
    const result = await runTransport(route[i], body);
    if (!isTransportFailure(result)) return failures.length ? { ...result, retried: true } : result;
    failures.push(route[i] + ': ' + (result.detail || result.error));
  }

  const allNetwork = failures.every((line) => !/HTTP \d+/.test(line));
  return { error: allNetwork ? 'network' : 'bad_response', detail: failures.join(' | ').slice(0, 400) };
}

// Кнопка «Проверить связь»: каждый путь отдельно, с понятным выводом.
async function cloudDiagnose() {
  if (BACKEND === 'supabase') {
    const result = await supabaseCall('ping', {});
    if (result.ok) return 'Supabase: работает (пользователей в базе: ' + result.users + ')\nВсё в порядке: вход должен работать.';
    return 'Supabase: ошибка — ' + (result.detail || result.error) + '\nПроверь, что SQL из server/supabase.sql выполнен в SQL Editor, и что ключ верный.';
  }
  if (LOCAL_MODE) {
    const result = await localCall('ping', {});
    return 'Режим «база в телефоне»: интернет и Google не нужны.\nПользователей в базе на этом телефоне: ' + (result.users || 0);
  }
  const body = JSON.stringify({ token: CLOUD_TOKEN, action: 'ping' });
  const lines = [];
  const details = [];
  for (const name of Object.keys(TRANSPORTS)) {
    const result = await runTransport(name, body);
    if (result.ok) {
      lines.push(name + ': работает (пользователей в базе: ' + result.users + ')');
    } else if (result.error === 'forbidden') {
      lines.push(name + ': сервер отвечает, но токен не совпал (CLOUD_TOKEN и TOKEN в Code.gs)');
    } else if (result.error === 'bad_action') {
      lines.push(name + ': сервер отвечает, но старая версия кода — опубликуй новое развёртывание');
    } else {
      lines.push(name + ': ошибка — ' + (result.detail || result.error));
      details.push(String(result.detail || ''));
    }
  }
  const working = lines.filter((line) => line.includes('работает')).length;
  if (working === lines.length) lines.push('Всё в порядке: вход должен работать.');
  else if (working) lines.push('Часть путей работает — вход будет работать через них.');
  else lines.push(diagnoseHint(details.join(' ')));
  return lines.join('\n');
}

function diagnoseHint(text) {
  if (/authoriz|permission|разреш|доступ к/i.test(text)) {
    return 'Что делать: в редакторе Apps Script выбери функцию setup, нажми «Выполнить» и разреши доступ к Диску. Потом сделай новое развёртывание.';
  }
  if (/sign in|accounts\.google|войти|вход|login/i.test(text)) {
    return 'Что делать: в развёртывании поставь «Выполнять от имени: Я» и «Доступ: Все» (не «Все с аккаунтом Google»), затем новое развёртывание и новая ссылка в CLOUD_URL.';
  }
  if (/HTTP 404|не найден|unable to open|Sorry/i.test(text)) {
    return 'Что делать: ссылка CLOUD_URL устарела или развёртывание удалено. Скопируй актуальную ссылку /exec в cloud.js.';
  }
  return 'Что делать: проверь интернет и откройте ссылку CLOUD_URL в браузере — должен показаться JSON с "ok":true.';
}

function saveSession() {
  writeStorage(SESSION_KEY, JSON.stringify(session));
}

function restoreSession() {
  try {
    session = JSON.parse(readStorage(SESSION_KEY));
  } catch {
    session = null;
  }
}

function sendSave(saved, owner) {
  cloudCall('save', { email: owner.email, session: owner.token, state: saved }).then((result) => {
    // Лимит и одобрение задаёт родитель: подтягиваем их из базы.
    if (result.ok && result.parent && session && session.email === owner.email) {
      state.parent = result.parent;
    }
  });
}

function cloudSave(saved) {
  if (!session || !cloudReady) return;
  if (pendingSave) clearTimeout(pendingSave.timer);
  const owner = session; // запоминаем, чей это прогресс
  pendingSave = {
    saved,
    owner,
    timer: setTimeout(() => {
      pendingSave = null;
      sendSave(saved, owner);
    }, 1500),
  };
}

// Отправить отложенное сохранение сразу (например, перед выходом из аккаунта).
function cloudFlush() {
  if (!pendingSave) return;
  clearTimeout(pendingSave.timer);
  sendSave(pendingSave.saved, pendingSave.owner);
  pendingSave = null;
}
