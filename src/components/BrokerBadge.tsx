import type { BrokerProfile } from '../types/trading';

interface BrokerBadgeProps {
  broker: Pick<BrokerProfile, 'shortName' | 'brandColor' | 'brandBg' | 'monogram'>;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function BrokerBadge({ broker, size = 'sm', className = '' }: BrokerBadgeProps) {
  const dims =
    size === 'xs'
      ? 'w-4 h-4 text-[8px]'
      : size === 'md'
        ? 'w-7 h-7 text-[11px]'
        : 'w-5 h-5 text-[9.5px]';

  return (
    <span
      title={broker.shortName}
      style={{ backgroundColor: broker.brandBg, color: broker.brandColor }}
      className={`inline-flex items-center justify-center rounded-full font-bold tracking-tight shrink-0 ring-1 ring-black/10 dark:ring-white/15 select-none ${dims} ${className}`}
    >
      {broker.monogram}
    </span>
  );
}
