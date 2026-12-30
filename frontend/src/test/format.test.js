import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  categoryStyle,
  extractDomain,
  formatDateTime,
  formatModelName,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  publisherInitials,
  truncate,
} from '../utils/format.js';

describe('format utilities', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats numbers compactly', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(1500)).toBe('1,500');
    expect(formatNumber(12500)).toBe('12.5k');
    expect(formatNumber(2_300_000)).toBe('2.3M');
  });

  it('formats percentages from 0..1 scores', () => {
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(0.456)).toBe('46%');
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(undefined)).toBe('0%');
  });

  it('shows a friendly model name instead of the raw OpenRouter slug', () => {
    expect(formatModelName('nvidia/nemotron-3.5-super-vl:free')).toBe('NVIDIA Nemotron 3.5');
    expect(formatModelName('ai:openrouter:nvidia/nemotron-3.5-super-vl:free')).toBe('NVIDIA Nemotron 3.5');
    expect(formatModelName('NVIDIA Nemotron 3.5')).toBe('NVIDIA Nemotron 3.5');
    expect(formatModelName('local_extractive')).toBe('local_extractive');
    expect(formatModelName(null)).toBe('');
  });

  it('formats relative times across units', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
    expect(formatRelativeTime('2026-06-15T11:59:40Z')).toBe('just now');
    expect(formatRelativeTime('2026-06-15T11:30:00Z')).toBe('30m ago');
    expect(formatRelativeTime('2026-06-15T09:00:00Z')).toBe('3h ago');
    expect(formatRelativeTime('2026-06-12T12:00:00Z')).toBe('3d ago');
    expect(formatRelativeTime('2026-05-01T12:00:00Z')).toMatch(/2026/);
    expect(formatRelativeTime(null)).toBe('');
  });

  it('handles invalid dates safely', () => {
    expect(formatDateTime('not-a-date')).toBe('—');
    expect(formatDateTime(null)).toBe('—');
  });

  it('truncates long text at a word boundary with an ellipsis', () => {
    expect(truncate('short', 20)).toBe('short');
    const result = truncate('The quick brown fox jumps over the lazy dog', 20);
    expect(result.endsWith('…')).toBe(true);
    expect(result.length).toBeLessThanOrEqual(21);
  });

  it('extracts clean hostnames and falls back for bad URLs', () => {
    expect(extractDomain('https://www.bbc.co.uk/news/articles/abc')).toBe('bbc.co.uk');
    expect(extractDomain('https://www.thehindu.com/news/')).toBe('thehindu.com');
    expect(extractDomain('not a url')).toBe('');
    expect(extractDomain(undefined)).toBe('');
  });

  it('derives publisher initials', () => {
    expect(publisherInitials('BBC News')).toBe('BN');
    expect(publisherInitials('The Guardian')).toBe('GU');
    expect(publisherInitials('The Hindu')).toBe('HI');
    expect(publisherInitials('')).toBe('?');
  });

  it('maps categories to styles and falls back to General', () => {
    expect(categoryStyle('Technology')).toMatch(/sky/);
    expect(categoryStyle('Unknown Category')).toBe(categoryStyle('General'));
    expect(categoryStyle(undefined)).toBe(categoryStyle('General'));
  });
});
