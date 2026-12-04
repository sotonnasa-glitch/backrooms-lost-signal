import fa from '../locales/fa.json';
import en from '../locales/en.json';

export type LanguageCode = 'fa' | 'en';

type Dict = typeof fa;

const DICTIONARIES: Record<LanguageCode, Dict> = { fa, en };

export function isRtlLanguage(lang: LanguageCode): boolean {
  return lang === 'fa';
}

export function translate(
  lang: LanguageCode,
  key: string,
  params?: Record<string, string | number>
): string {
  const parts = key.split('.');
  let current: unknown = DICTIONARIES[lang] ?? DICTIONARIES.fa;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      current = undefined;
      break;
    }
  }
  let text = typeof current === 'string' ? current : key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`{{${k}}}`, String(v));
    }
  }
  return text;
}
