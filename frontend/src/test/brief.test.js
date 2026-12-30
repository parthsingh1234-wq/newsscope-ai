import { describe, expect, it } from 'vitest';
import { parseBriefSections } from '../utils/brief.js';

describe('parseBriefSections', () => {
  it('splits labeled AI briefs into ordered sections', () => {
    const text = [
      'BOTTOM LINE: Parliament approved the data protection bill.',
      'WHAT HAPPENED: Lawmakers voted 312-98 after a long debate.',
      'The rules take effect next April.',
      'KEY DETAILS: Fines can reach four percent of global turnover.',
      'WHY IT MATTERS: Companies face a new compliance regime.',
      'WHAT REMAINS UNCLEAR: The regulator has not been named.',
    ].join('\n');

    const sections = parseBriefSections(text);
    expect(sections.map((section) => section.label)).toEqual([
      'BOTTOM LINE',
      'WHAT HAPPENED',
      'KEY DETAILS',
      'WHY IT MATTERS',
      'WHAT REMAINS UNCLEAR',
    ]);
    expect(sections[0].body).toBe('Parliament approved the data protection bill.');
    expect(sections[1].body).toBe(
      'Lawmakers voted 312-98 after a long debate.\nThe rules take effect next April.',
    );
    expect(sections[2].body).toContain('four percent');
  });

  it('accepts bold markdown labels and common label aliases', () => {
    const text = [
      '**THE BOTTOM LINE:** Officials will meet next week.',
      '**WHAT HAPPENED**: Talks resume after a border agreement.',
      'KEY POINTS: The agenda is not public.',
    ].join('\n');

    const sections = parseBriefSections(text);
    expect(sections).toEqual([
      { label: 'BOTTOM LINE', body: 'Officials will meet next week.' },
      { label: 'WHAT HAPPENED', body: 'Talks resume after a border agreement.' },
      { label: 'KEY DETAILS', body: 'The agenda is not public.' },
    ]);
  });

  it('parses live web briefing labels, bare labels and bullet lines', () => {
    const text = [
      'BOTTOM LINE: India cleared a defence plan [reuters.com](https://www.reuters.com/world/india/defence).',
      '',
      'LATEST DEVELOPMENTS:',
      '- The ministry approved the plan.',
      '- State polls are under way.',
      '',
      'TOP STORIES',
      'An alias section for the same label.',
      'WHY IT MATTERS: It reshapes air defence.',
      'WHAT REMAINS UNCLEAR: Contract values were not disclosed.',
    ].join('\n');

    const sections = parseBriefSections(text);
    expect(sections.map((section) => section.label)).toEqual([
      'BOTTOM LINE',
      'LATEST DEVELOPMENTS',
      'LATEST DEVELOPMENTS',
      'WHY IT MATTERS',
      'WHAT REMAINS UNCLEAR',
    ]);
    expect(sections[1].body).toBe('- The ministry approved the plan.\n- State polls are under way.');
    expect(sections[0].body).toContain('[reuters.com](https://www.reuters.com/world/india/defence)');
    expect(sections[2].body).toBe('An alias section for the same label.');
    expect(sections[3].body).toBe('It reshapes air defence.');
  });

  it('returns an empty list for unlabeled local extractive summaries', () => {
    expect(
      parseBriefSections('Senior officials will meet next week, according to a joint statement.'),
    ).toEqual([]);
    expect(parseBriefSections('')).toEqual([]);
    expect(parseBriefSections(null)).toEqual([]);
  });
});
