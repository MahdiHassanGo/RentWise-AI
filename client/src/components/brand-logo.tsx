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
        <rect width="32" height="32" rx="7" fill="#131B2E" />
        <path d="M6 25V12L15.5 6.5L21 9.8V25H16.5V15.5H10.5V25H6Z" fill="#53A2C7" />
        <path d="M21 13.5H26V25H21V13.5Z" fill="#324E90" />
        <rect x="6" y="24" width="20" height="2" fill="#CFD661" />
        <rect x="12" y="18" width="3" height="3.5" rx="0.5" fill="#FBFDD8" />
        <rect x="22.5" y="16" width="2" height="2.5" rx="0.4" fill="#CFD661" />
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
