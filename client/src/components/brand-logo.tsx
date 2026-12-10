interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width={compact ? 30 : 34}
        height={compact ? 30 : 34}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="7" fill="#1B1915" />
        <path d="M6 25V12.5L15.5 6.5L22 10.6V25H17.5V15.5H10.5V25H6Z" fill="#7D9C65" />
        <path d="M22 14H26V25H22V14Z" fill="#B93636" />
        <rect x="12.5" y="18" width="3" height="3.5" rx="0.5" fill="#FFF2A0" />
        <rect x="23" y="16.5" width="2" height="2.5" rx="0.4" fill="#FF9C4C" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
          RentWise{' '}
          <span className="font-mono text-xs font-medium text-[var(--accent-teal-strong)]">
            AI
          </span>
        </span>
        {!compact && (
          <span className="mt-0.5 text-[11px] font-normal text-[var(--text-muted)]">
            Dhaka housing ledger
          </span>
        )}
      </span>
    </span>
  );
}
