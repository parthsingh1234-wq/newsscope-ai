import { ExternalLink } from 'lucide-react';

// Renders the small, safe subset of markdown used in live web briefings:
// paragraphs, bullet/numbered lists, **bold** and inline [label](https://…)
// links. Everything is built as React nodes (never injected as HTML), and only
// http(s) links are turned into anchors.

const LINK_PATTERN = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
const BOLD_PATTERN = /\*\*([^*]+)\*\*/g;
const BULLET_PATTERN = /^(?:[-*•]|\d+[.)])\s+(.*)$/;

function safeHttpUrl(raw) {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

function renderBold(text, keyPrefix) {
  const nodes = [];
  let lastIndex = 0;
  let index = 0;
  for (const match of String(text).matchAll(BOLD_PATTERN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) nodes.push(text.slice(lastIndex, start));
    nodes.push(<strong key={`${keyPrefix}-b${index}`}>{match[1]}</strong>);
    lastIndex = start + match[0].length;
    index += 1;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function renderInline(text, keyPrefix) {
  const nodes = [];
  let lastIndex = 0;
  let index = 0;
  for (const match of String(text).matchAll(LINK_PATTERN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      nodes.push(...renderBold(text.slice(lastIndex, start), `${keyPrefix}-t${index}`));
    }
    const [full, label, rawUrl] = match;
    const href = safeHttpUrl(rawUrl);
    if (href) {
      nodes.push(
        <a
          key={`${keyPrefix}-a${index}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-bbc-red underline decoration-bbc-red/40 underline-offset-2 transition-colors hover:decoration-bbc-red dark:text-red-300 dark:decoration-red-300/40 dark:hover:decoration-red-300"
        >
          {renderBold(label, `${keyPrefix}-l${index}`)}
          <ExternalLink className="ml-0.5 inline h-3 w-3 -translate-y-px" aria-hidden="true" />
        </a>,
      );
    } else {
      nodes.push(full);
    }
    lastIndex = start + full.length;
    index += 1;
  }
  if (lastIndex < text.length) {
    nodes.push(...renderBold(text.slice(lastIndex), `${keyPrefix}-tail`));
  }
  return nodes;
}

export function parseRichBlocks(text) {
  const blocks = [];
  let paragraph = [];
  let bullets = [];
  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };
  const flushBullets = () => {
    if (!bullets.length) return;
    blocks.push({ type: 'bullets', items: bullets });
    bullets = [];
  };
  String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) {
        flushParagraph();
        return;
      }
      const bullet = line.match(BULLET_PATTERN);
      if (bullet) {
        flushParagraph();
        bullets.push(bullet[1].trim());
        return;
      }
      flushBullets();
      paragraph.push(line);
    });
  flushParagraph();
  flushBullets();
  return blocks;
}

export default function RichText({ text, className = '' }) {
  const blocks = parseRichBlocks(text);
  return (
    <div className={`space-y-2.5 ${className}`}>
      {blocks.map((block, blockIndex) =>
        block.type === 'bullets' ? (
          <ul key={`block-${blockIndex}`} className="space-y-2">
            {block.items.map((item, itemIndex) => (
              <li key={`item-${blockIndex}-${itemIndex}`} className="relative pl-4">
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-[0.68em] h-1.5 w-1.5 rounded-full bg-bbc-red dark:bg-red-300"
                />
                {renderInline(item, `li-${blockIndex}-${itemIndex}`)}
              </li>
            ))}
          </ul>
        ) : (
          <p key={`block-${blockIndex}`}>{renderInline(block.text, `p-${blockIndex}`)}</p>
        ),
      )}
    </div>
  );
}
