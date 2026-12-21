// Безопасная работа с памятью телефона: если она недоступна, приложение не падает.

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Память недоступна — продолжаем без сохранения.
  }
}

function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Память недоступна — ничего не делаем.
  }
}
