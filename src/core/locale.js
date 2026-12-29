import en from '../locales/en.js';
import zhCN from '../locales/zh-CN.js';
import { store } from './store.js';

const DICTIONARIES = { en, 'zh-CN': zhCN };
const LANGUAGE = 'shadeland.language';

export const LANGUAGE_NAMES = Object.fromEntries(Object.entries(DICTIONARIES).map(([code, { languageName }]) => [code, languageName]));
export let language, strings;

const listeners = new Set();
export const onLanguageChange = (fn) => listeners.add(fn);

function applyLanguage(code) {
  language = code;
  strings = DICTIONARIES[code];
  document.documentElement.lang = code;
  listeners.forEach((fn) => fn());
}

export function chooseLanguage(code) {
  store.set(LANGUAGE, code);
  applyLanguage(code);
}

const primaryTag = (tag) => tag.toLowerCase().split('-')[0];
const supportedLanguage = (tag) => Object.keys(DICTIONARIES).find((code) => primaryTag(code) === primaryTag(tag));
const browserLanguage = () => navigator.languages.map(supportedLanguage).find(Boolean) ?? 'en';

const chosen = store.get(LANGUAGE, null);
applyLanguage(Object.hasOwn(DICTIONARIES, chosen) ? chosen : browserLanguage());
