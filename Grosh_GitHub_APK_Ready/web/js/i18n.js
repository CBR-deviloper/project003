// Перевод интерфейса. Исходный язык — русский, остальные берутся из TRANSLATIONS.
//
// Переводится только то, что видит человек (текст, placeholder, aria-label).
// Атрибуты data-* не трогаем: по ним работает логика кнопок.

const LANGUAGE_KEY = 'grosh-language';
const LANGUAGES = { ru: 'RU', hy: 'ՀԱՅ', en: 'EN' };

let language = readStorage(LANGUAGE_KEY) || 'ru';

// Длинные фразы заменяем раньше коротких.
const PHRASES = Object.keys(TRANSLATIONS).sort((a, b) => b.length - a.length);
const CYRILLIC = /[а-яё]/i;

function setLanguage(code) {
  language = code;
  writeStorage(LANGUAGE_KEY, code);
}

function translate(text) {
  if (language === 'ru') return text;
  const column = language === 'hy' ? 0 : 1;

  // 1. Строка целиком есть в словаре.
  if (TRANSLATIONS[text]) return TRANSLATIONS[text][column];
  const trimmed = text.trim();
  if (TRANSLATIONS[trimmed]) return text.replace(trimmed, () => TRANSLATIONS[trimmed][column]);

  // 2. Строка составная, например «Цель: 30 000 ₽».
  return PHRASES.reduce((result, phrase) => replacePhrase(result, phrase, column), text);
}

// Заменяет фразу, только если она не часть более длинного русского предложения:
// иначе «Все» испортило бы слово «Всего».
function replacePhrase(text, phrase, column) {
  const isPrefix = /[:,]\s*$/.test(phrase); // «Привет, » — дальше идёт имя
  const pieces = text.split(phrase);
  let result = pieces[0];

  for (let i = 1; i < pieces.length; i++) {
    const before = (result + phrase.match(/^\s*/)[0]).trimEnd().slice(-1);
    const after = (phrase.match(/\s*$/)[0] + pieces[i]).trimStart().charAt(0);
    const insideSentence = CYRILLIC.test(before) || (!isPrefix && CYRILLIC.test(after));

    result += (insideSentence ? phrase : TRANSLATIONS[phrase][column]) + pieces[i];
  }
  return result;
}

function translateElement(root) {
  if (language === 'ru') return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    walker.currentNode.textContent = translate(walker.currentNode.textContent);
  }

  root.querySelectorAll('[placeholder], [aria-label]').forEach((element) => {
    for (const name of ['placeholder', 'aria-label']) {
      if (element.hasAttribute(name)) {
        element.setAttribute(name, translate(element.getAttribute(name)));
      }
    }
  });
}
