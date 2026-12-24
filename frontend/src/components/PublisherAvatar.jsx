import { publisherColor, publisherInitials } from '../utils/format.js';

const SIZES = {
  sm: 'h-6 w-6 text-[10px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-10 w-10 text-sm',
};

export default function PublisherAvatar({ name = '', size = 'md', className = '' }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold uppercase tracking-tight text-white ${SIZES[size] || SIZES.md} ${publisherColor(name)} ${className}`}
      aria-hidden="true"
      title={name}
    >
      {publisherInitials(name)}
    </span>
  );
}
