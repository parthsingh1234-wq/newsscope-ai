import { parseBriefSections } from '../utils/brief.js';
import RichText from './RichText.jsx';

const BODY_SIZES = {
  sm: 'text-[15px] leading-[1.6]',
  base: 'text-[16px] leading-[1.65]',
  lg: 'text-[17px] leading-[1.68]',
  xl: 'text-[18px] leading-[1.7]',
};

/**
 * Renders a labeled AI brief/synthesis as distinct editorial sections.
 * Falls back to the raw paragraph when no labels are present (local extractive
 * summaries, custom model output, etc.).
 */
export default function BriefSections({ text, size = 'base', className = '', richLinks = false }) {
  const sections = parseBriefSections(text);
  const bodyClass = BODY_SIZES[size] || BODY_SIZES.base;
  const toneClass = 'font-body text-ink-700 dark:text-slate-100';
  const featuredBodyClass = 'font-semibold leading-[1.55] text-ink dark:text-white';
  if (!sections.length) {
    if (richLinks) {
      return <RichText text={text} className={`${toneClass} ${bodyClass} ${className}`} />;
    }
    return (
      <p className={`whitespace-pre-line ${toneClass} ${bodyClass} ${className}`}>
        {text}
      </p>
    );
  }
  return (
    <div className={`space-y-4 ${className}`}>
      {sections.map((section, index) => {
        const featured = section.label === 'BOTTOM LINE' && index === 0;
        return (
          <section
            key={`${section.label}-${index}`}
            className={
              featured
                ? 'rounded-r-xl border-l-[3px] border-bbc-red bg-bbc-red-soft/50 py-2 pl-3.5 pr-3 dark:border-red-400 dark:bg-red-500/10'
                : index > 0
                  ? 'border-t border-rule pt-4 dark:border-white/10'
                  : ''
            }
          >
            <h3 className="mb-1.5 font-display text-[11px] font-bold uppercase leading-none tracking-[0.08em] text-bbc-red dark:text-red-300">
              {section.label}
            </h3>
            {richLinks ? (
              <RichText
                text={section.body}
                className={featured ? `text-[17px] ${featuredBodyClass}` : `${toneClass} ${bodyClass}`}
              />
            ) : (
              <p
                className={`whitespace-pre-line font-body ${
                  featured ? `text-[17px] ${featuredBodyClass}` : `${toneClass} ${bodyClass}`
                }`}
              >
                {section.body}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
