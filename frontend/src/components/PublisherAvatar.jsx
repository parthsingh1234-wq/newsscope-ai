import { publisherInitials } from '../utils/format.js';

const SIZES = {
  sm: 'h-6 w-6 text-[10px]',
  md: 'h-7 w-7 text-[11px]',
  lg: 'h-9 w-9 text-xs',
};

// Editorial publisher mark: a rounded ink monogram with the publisher's initials.
export default function PublisherAvatar({ name = '', size = 'md', className = '' }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-ink font-display font-bold uppercase leading-none tracking-[0.02em] text-white dark:bg-slate-100 dark:text-ink ${SIZES[size] || SIZES.md} ${className}`}
      aria-hidden="true"
      title={name}
    >
      {publisherInitials(name)}
    </span>
  );
}
