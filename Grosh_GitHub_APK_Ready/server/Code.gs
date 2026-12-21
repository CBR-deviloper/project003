// Сервер «Гроша» на Google Apps Script. База данных — файл grosh-db.json на твоём Google Диске.
// Вставь этот код в свой скрипт целиком (заменив старый) и опубликуй новую версию.

const TOKEN = 'QWERTYUIOPASDFGHJKLZXCVBNM'; // должен совпадать с CLOUD_TOKEN в web/js/cloud.js
const DB_NAME = 'grosh-db.json';
const EMAIL = /^\S+@\S+\.\S+$/;

/* ---------- работа с файлом-базой ---------- */

function getFile_() {
  const files = DriveApp.getFilesByName(DB_NAME);
  if (files.hasNext()) return files.next();
  return DriveApp.createFile(DB_NAME, JSON.stringify({ users: {} }), MimeType.PLAIN_TEXT);
}

function readDb_(file) {
  const text = file.getBlob().getDataAsString().replace(/^\uFEFF/, '').trim();
  if (!text) return { users: {} };
  // Если файл повреждён, бросаем ошибку, а не затираем базу пустой.
  const db = JSON.parse(text);
  db.users = db.users || {};
  return db;
}

function json_(object) {
  return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(ContentService.MimeType.JSON);
}

const norm_ = (email) => String(email || '').trim().toLowerCase();
const newToken_ = () => Utilities.getUuid() + Utilities.getUuid();

function hash_(salt, password) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + password,
    Utilities.Charset.UTF_8,
  );
  return bytes.map((b) => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

// Ребёнок по почте и токену сессии (или null).
function auth_(db, d) {
  const user = db.users[norm_(d.email)];
  return user && (user.sessions || []).indexOf(d.session) >= 0 ? user : null;
}

function profile_(user) {
  return { name: user.name, age: user.age, email: user.email, parentEmail: user.parentEmail };
}

// Что родитель видит о ребёнке.
function childView_(user) {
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

/* ---------- действия: каждое возвращает [ответ, нужно_ли_сохранить_базу] ---------- */

const ACTIONS = {
  // Проверка связи из приложения (кнопка «Проверить связь»): читает базу на Диске.
  ping(db) {
    return [{ ok: true, users: Object.keys(db.users).length, time: new Date().toISOString() }];
  },

  // Регистрация ребёнка.
  register(db, d) {
    const email = norm_(d.email);
    const parentEmail = norm_(d.parentEmail);
    if (!EMAIL.test(email) || !EMAIL.test(parentEmail)) return [{ error: 'bad_email' }];
    if (email === parentEmail) return [{ error: 'same_email' }];
    if (String(d.password || '').length < 6) return [{ error: 'weak_password' }];
    if (db.users[email]) return [{ error: 'exists' }];

    const salt = Utilities.getUuid();
    const session = newToken_();
    db.users[email] = {
      name: String(d.name || '').slice(0, 60),
      age: Number(d.age) || 0,
      email: email,
      parentEmail: parentEmail,
      salt: salt,
      hash: hash_(salt, String(d.password)),
      sessions: [session],
      state: d.state || {},
      createdAt: new Date().toISOString(),
    };
    return [{ ok: true, session: session }, true];
  },

  // Вход ребёнка: ищем почту в базе и сверяем пароль.
  login(db, d) {
    const user = db.users[norm_(d.email)];
    if (!user) return [{ error: 'no_user' }];
    if (!user.salt || hash_(user.salt, String(d.password || '')) !== user.hash) return [{ error: 'bad_password' }];

    const session = newToken_();
    user.sessions = (user.sessions || []).concat(session).slice(-5);
    return [{ ok: true, session: session, profile: profile_(user), state: user.state }, true];
  },

  // Загрузка данных при запуске приложения.
  load(db, d) {
    const user = auth_(db, d);
    if (!user) return [{ error: 'bad_session' }];
    return [{ ok: true, profile: profile_(user), state: user.state }];
  },

  // Сохранение прогресса. Настройки родителя ребёнок менять не может: берём их из базы.
  save(db, d) {
    const user = auth_(db, d);
    if (!user) return [{ error: 'bad_session' }];
    if (!d.state || typeof d.state !== 'object') return [{ error: 'bad_request' }];

    const parent = user.state && user.state.parent;
    user.state = d.state;
    if (parent) user.state.parent = parent;
    return [{ ok: true, parent: user.state.parent }, true];
  },

  // Вход родителя: есть ли такая почта среди «почт родителей» в базе.
  parentLogin(db, d) {
    const parentEmail = norm_(d.parentEmail);
    const children = Object.keys(db.users)
      .map((key) => db.users[key])
      .filter((user) => user && norm_(user.parentEmail) === parentEmail)
      .map(childView_);
    if (!children.length) return [{ error: 'no_parent' }];
    return [{ ok: true, children: children }];
  },

  // Родитель меняет лимит и одобрение у своего ребёнка.
  parentUpdate(db, d) {
    const user = db.users[norm_(d.childEmail)];
    if (!user || norm_(user.parentEmail) !== norm_(d.parentEmail)) return [{ error: 'forbidden' }];

    const limit = Math.max(500, Math.min(100000, Math.round(Number(d.parent && d.parent.limit) || 2000)));
    user.state = user.state || {};
    user.state.parent = { limit: limit, approvalRequired: !!(d.parent && d.parent.approvalRequired) };
    return [{ ok: true, parent: user.state.parent }, true];
  },
};

/* ---------- вход в скрипт ---------- */

const mask_ = (email) => String(email || '').replace(/^(.).*(@.*)$/, '$1***$2');

// ВАЖНО: один раз запусти эту функцию в редакторе (кнопка «Выполнить») и разреши доступ к Диску.
// Без этого Google блокирует любой запрос приложения к Диску.
function setup() {
  const file = getFile_();
  const db = readDb_(file);
  Logger.log('Готово. Файл базы: ' + file.getName() + ', пользователей: ' + Object.keys(db.users).length);
}

// Любое действие через GET: ?d=<json>[&callback=<имя>]. Работает везде, где не проходит POST:
// браузер без CORS-заголовков, WebView, редиректы Google. С callback отвечает как <script> (JSONP).
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.d) {
    let result;
    try {
      result = handle_(JSON.parse(p.d));
    } catch (error) {
      result = { error: 'bad_request' };
    }
    if (p.callback && /^[A-Za-z0-9_$.]+$/.test(p.callback)) {
      return ContentService.createTextOutput(p.callback + '(' + JSON.stringify(result) + ');')
        .setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    return json_(result);
  }

  // Диагностика: открой ссылку скрипта (/exec) в браузере. Почты скрыты.
  try {
    const files = DriveApp.getFilesByName(DB_NAME);
    let count = 0;
    while (files.hasNext()) { files.next(); count++; }
    const db = count ? readDb_(getFile_()) : { users: {} };
    const users = Object.keys(db.users).map((key) => {
      const u = db.users[key] || {};
      return { email: mask_(key), parent: mask_(u.parentEmail), hasPassword: !!(u.salt && u.hash), hasState: !!u.state };
    });
    return json_({ ok: true, service: 'grosh', files: count, users: users });
  } catch (error) {
    return json_({ ok: false, error: String(error && error.message ? error.message : error) });
  }
}

// Выполняет одно действие и возвращает объект-ответ (всегда без исключений).
function handle_(d) {
  if (!d || d.token !== TOKEN) return { error: 'forbidden' };
  const handler = ACTIONS[d.action];
  if (!handler) return { error: 'bad_action' };

  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    lock.waitLock(25000);
    locked = true;
    const file = getFile_();
    const db = readDb_(file);
    const result = handler(db, d);
    if (result[1]) file.setContent(JSON.stringify(db));
    return result[0];
  } catch (error) {
    return { error: 'server', detail: String(error && error.message ? error.message : error) };
  } finally {
    if (locked) lock.releaseLock();
  }
}

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (error) {
    return json_({ error: 'bad_request' });
  }
  return json_(handle_(d));
}
