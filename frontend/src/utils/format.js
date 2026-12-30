export const CATEGORY_STYLES = {
  'Artificial Intelligence': 'bg-cyan-500/10 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300 ring-1 ring-inset ring-cyan-500/25',
  'Conflict & Security': 'bg-red-500/10 text-red-700 dark:bg-red-500/15 dark:text-red-300 ring-1 ring-inset ring-red-500/20',
  Defence: 'bg-lime-500/10 text-lime-700 dark:bg-lime-500/15 dark:text-lime-300 ring-1 ring-inset ring-lime-500/20',
  Politics: 'bg-violet-500/10 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 ring-1 ring-inset ring-violet-500/20',
  'Business & Economy': 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/20',
  Technology: 'bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 ring-1 ring-inset ring-sky-500/20',
  'Science & Space': 'bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300 ring-1 ring-inset ring-indigo-500/20',
  Health: 'bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 ring-1 ring-inset ring-rose-500/20',
  'Climate & Environment': 'bg-teal-500/10 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300 ring-1 ring-inset ring-teal-500/20',
  Sports: 'bg-orange-500/10 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300 ring-1 ring-inset ring-orange-500/20',
  Entertainment: 'bg-pink-500/10 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300 ring-1 ring-inset ring-pink-500/20',
  World: 'bg-blue-500/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 ring-1 ring-inset ring-blue-500/20',
  General: 'bg-slate-500/10 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300 ring-1 ring-inset ring-slate-500/20',
};

export const CHART_COLORS = [
  '#bb1919',
  '#202224',
  '#ffd000',
  '#ff4f00',
  '#5a5d61',
  '#0f766e',
  '#a31515',
  '#8b8d90',
  '#cc7a00',
  '#3a3c3e',
  '#e07070',
  '#b8b8b8',
];

const PUBLISHER_ACCENTS = [
  'bg-blue-600',
  'bg-red-600',
  'bg-teal-600',
  'bg-amber-600',
  'bg-violet-600',
  'bg-rose-600',
  'bg-cyan-700',
  'bg-emerald-600',
  'bg-indigo-600',
  'bg-orange-600',
  'bg-fuchsia-600',
  'bg-sky-700',
];

export function categoryStyle(category) {
  return CATEGORY_STYLES[category] || CATEGORY_STYLES.General;
}

export function publisherInitials(name = '') {
  const cleaned = name
    .replace(/\b(the)\b/gi, '')
    .replace(/[^a-zA-Z0-9 ]/g, ' ')
    .trim();
  if (!cleaned) return '?';
  const words = cleaned.split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function publisherColor(name = '') {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PUBLISHER_ACCENTS[hash % PUBLISHER_ACCENTS.length];
}

export function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value) {
  const date = typeof value === 'string' || value instanceof Date ? parseDate(value) : value;
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatDateShort(value) {
  const date = typeof value === 'string' || value instanceof Date ? parseDate(value) : value;
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatRelativeTime(value) {
  const date = typeof value === 'string' || value instanceof Date ? parseDate(value) : value;
  if (!date) return '';
  const diffSeconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'just now';
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDateShort(date);
}

export function formatNumber(value) {
  const number = Number(value || 0);
  if (number >= 1_000_000) return `${(number / 1_000_000).toFixed(1)}M`;
  if (number >= 10_000) return `${(number / 1000).toFixed(1)}k`;
  return new Intl.NumberFormat('en-US').format(number);
}

export function formatPercent(value) {
  const number = Number(value || 0);
  return `${Math.round(number * 100)}%`;
}

// Friendly display labels for hosted model identifiers. API payloads keep the
// raw OpenRouter slug (for configuration and attribution); the UI should not
// make readers parse vendor prefixes or ":free" suffixes.
const MODEL_DISPLAY_NAMES = [
  { pattern: /nemotron[\s._/-]*3\.5/i, label: 'NVIDIA Nemotron 3.5' },
];

export function formatModelName(value) {
  if (!value) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  // "generated_by" identifiers look like "ai:openrouter:<model-slug>".
  const modelPart = raw.replace(/^ai:[^:]+:/i, '');
  const known = MODEL_DISPLAY_NAMES.find((entry) => entry.pattern.test(modelPart));
  return known ? known.label : raw;
}

export function truncate(text, max = 180) {
  if (!text) return '';
  if (text.length <= max) return text;
  return `${text.slice(0, max).trimEnd()}…`;
}

export function extractDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function classNames(...values) {
  return values.filter(Boolean).join(' ');
}
