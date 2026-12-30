import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import RichText, { parseRichBlocks } from '../components/RichText.jsx';

describe('parseRichBlocks', () => {
  it('groups bullet lines into a list and keeps paragraphs separate', () => {
    const blocks = parseRichBlocks(
      ['First paragraph line one', 'line two.', '', '- Bullet one', '- Bullet two', '', 'Closing paragraph.'].join('\n'),
    );
    expect(blocks).toEqual([
      { type: 'paragraph', text: 'First paragraph line one line two.' },
      { type: 'bullets', items: ['Bullet one', 'Bullet two'] },
      { type: 'paragraph', text: 'Closing paragraph.' },
    ]);
  });
});

describe('RichText', () => {
  it('renders inline markdown links as safe external anchors and bold as strong', () => {
    render(
      <RichText
        text={'BOTTOM LINE: **Defence** plan cleared [reuters.com](https://www.reuters.com/world/india/defence-123).'}
      />,
    );
    const link = screen.getByRole('link', { name: /reuters\.com/i });
    expect(link).toHaveAttribute('href', 'https://www.reuters.com/world/india/defence-123');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('Defence').tagName).toBe('STRONG');
    expect(screen.queryByText(/\[reuters\.com\]/)).not.toBeInTheDocument();
  });

  it('renders bullet points as a list and never turns unsafe links into anchors', () => {
    render(
      <RichText
        text={['- First [thehindu.com](https://www.thehindu.com/elections)', '- Second [bad](javascript:alert(1))'].join('\n')}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    const items = screen.getAllByRole('listitem');
    expect(items[1]).toHaveTextContent('[bad](javascript:alert(1))');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /thehindu\.com/i })).toHaveAttribute(
      'href',
      'https://www.thehindu.com/elections',
    );
  });
});
