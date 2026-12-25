'use client';

import {
  AnimatePresence,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export const ARCHITECT_EASE = [0.22, 1, 0.36, 1] as const;

export function RevealBlock({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 1, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.38, delay: Math.min(delay, 0.24), ease: ARCHITECT_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** 7. Card slide-in: tight directional stagger capped at 6 visible items. */
export function CardSlideIn({
  children,
  index = 0,
  className,
}: {
  children: ReactNode;
  index?: number;
  className?: string;
}) {
  const cappedDelay = Math.min(index, 5) * 0.045;
  return (
    <motion.div
      initial={{ opacity: 1, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.04 }}
      transition={{ duration: 0.34, delay: cappedDelay, ease: ARCHITECT_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MaskedHeadline({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const words = text.split(' ');
  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, index) => (
        <span key={`${word}-${index}`} className="inline-block overflow-hidden align-bottom" aria-hidden="true">
          <motion.span
            className="inline-block"
            initial={{ y: '100%', opacity: 0.9 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{
              duration: 0.44,
              delay: index * 0.035,
              ease: ARCHITECT_EASE,
            }}
          >
            {word}
            {index < words.length - 1 ? '\u00A0' : ''}
          </motion.span>
        </span>
      ))}
    </h1>
  );
}

/** 9. Built underline heading rule — fixed token (was missing --brand-olive). */
export function ScrollHeading({
  id,
  text,
  className,
}: {
  id?: string;
  text: string;
  className?: string;
}) {
  return (
    <motion.div
      className="inline-block"
      initial={{ opacity: 1, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.38, ease: ARCHITECT_EASE }}
    >
      <h2 id={id} className={className}>
        {text}
      </h2>
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 0.25 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.48, delay: 0.08, ease: ARCHITECT_EASE }}
        className="mt-1.5 block h-[2px] w-11 origin-left bg-[var(--brand-cerulean)]"
      />
    </motion.div>
  );
}

export function ScrollProgressRule() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[var(--brand-cerulean)]"
    />
  );
}

/** Detect which edge the pointer entered from for Direction Fill. */
export function getEntryDirection(e: React.PointerEvent<HTMLElement>): 'left' | 'right' | 'top' | 'bottom' {
  const rect = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - rect.left) / Math.max(rect.width, 1);
  const y = (e.clientY - rect.top) / Math.max(rect.height, 1);
  const dLeft = x;
  const dRight = 1 - x;
  const dTop = y;
  const dBottom = 1 - y;
  const min = Math.min(dLeft, dRight, dTop, dBottom);
  if (min === dRight) return 'right';
  if (min === dTop) return 'top';
  if (min === dBottom) return 'bottom';
  return 'left';
}

export function attachDirectionFillHandlers() {
  return {
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.dataset.dir = getEntryDirection(e);
    },
    onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.dataset.dir = getEntryDirection(e);
    },
  };
}

/** 8. Viewfinder corner-bracket frame. */
export function ViewfinderBrackets({
  color = 'var(--brand-cream)',
}: {
  color?: string;
}) {
  const style = { borderColor: color };
  return (
    <>
      <span aria-hidden="true" style={style} className="rw-vf-corner rw-vf-tl" />
      <span aria-hidden="true" style={style} className="rw-vf-corner rw-vf-tr" />
      <span aria-hidden="true" style={style} className="rw-vf-corner rw-vf-bl" />
      <span aria-hidden="true" style={style} className="rw-vf-corner rw-vf-br" />
    </>
  );
}

/** 4. Spinning stamp — circular architectural ledger seal tied gently to scroll + hover. */
export function SpinningStamp({
  label = 'DHAKA · COST LEDGER · BDT · ',
  sublabel = 'BDT',
  className = '',
}: {
  label?: string;
  sublabel?: string;
  className?: string;
}) {
  const rawId = useId();
  const pathId = `stamp-path-${rawId.replace(/:/g, '')}`;
  const { scrollYProgress } = useScroll();
  const scrollRotate = useTransform(scrollYProgress, [0, 1], [0, 120]);
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      aria-hidden="true"
      style={{ rotate: scrollRotate }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className={`pointer-events-auto select-none ${className}`}
    >
      <motion.svg
        width="82"
        height="82"
        viewBox="0 0 100 100"
        animate={{ rotate: hovered ? 45 : 0 }}
        transition={{ duration: 0.45, ease: ARCHITECT_EASE }}
        className="drop-shadow-xs"
      >
        <defs>
          <path
            id={pathId}
            d="M 50,50 m -36,0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
          />
        </defs>
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="var(--bg-surface)"
          fillOpacity="0.92"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <circle
          cx="50"
          cy="50"
          r="22"
          fill="none"
          stroke="var(--brand-cerulean)"
          strokeWidth="1"
          strokeOpacity="0.6"
        />
        <text
          fill="var(--accent-teal-strong)"
          fontSize="7.4"
          fontFamily="var(--font-mono), monospace"
          letterSpacing="1.05"
        >
          <textPath href={`#${pathId}`} startOffset="0%">
            {label}
          </textPath>
        </text>
        <text
          x="50"
          y="53.5"
          textAnchor="middle"
          fill="var(--text-primary)"
          fontSize="10"
          fontWeight="600"
          fontFamily="var(--font-mono), monospace"
        >
          {sublabel}
        </text>
      </motion.svg>
    </motion.div>
  );
}

/** 10. Swelling ring dot for genuine live/available indicators or selection bursts. */
export function SwellingRingDot({
  live = false,
  burstKey,
  className = 'text-[var(--positive)]',
}: {
  live?: boolean;
  burstKey?: number | string | boolean;
  className?: string;
}) {
  return (
    <span
      key={burstKey !== undefined ? String(burstKey) : undefined}
      aria-hidden="true"
      className={`relative inline-flex h-2 w-2 shrink-0 rounded-full bg-current ${
        live ? 'rw-swell-live' : burstKey ? 'rw-swell-once' : ''
      } ${className}`}
    />
  );
}

export interface SplitActionOption {
  label: string;
  description?: string;
  href: string;
}

/** 2. Split button — shared control radius primary link + attached quick-prompt menu. */
export function SplitActionButton({
  href,
  label,
  icon,
  options,
  menuLabel = 'More actions',
  className = '',
}: {
  href: string;
  label: string;
  icon?: ReactNode;
  options: SplitActionOption[];
  menuLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fillHandlers = attachDirectionFillHandlers();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative inline-flex items-stretch ${className}`}>
      <Link
        href={href}
        {...fillHandlers}
        className="rw-dir-fill inline-flex min-h-11 items-center gap-2 rounded-l-lg bg-[var(--accent-btn)] px-4 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.985]"
      >
        {icon}
        <span className="whitespace-nowrap">{label}</span>
      </Link>
      <span aria-hidden="true" className="w-px bg-white/25" />
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={menuLabel}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 w-10 items-center justify-center rounded-r-lg bg-[var(--accent-btn)] text-white transition-colors duration-150 hover:bg-[var(--accent-btn-hover)] active:scale-[0.98] cursor-pointer"
      >
        <ChevronDown
          className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.16, ease: ARCHITECT_EASE }}
            style={{ transformOrigin: 'top right' }}
            className="absolute right-0 top-[calc(100%+6px)] z-30 w-64 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-float)]"
          >
            {options.map((opt) => (
              <Link
                key={opt.href}
                role="menuitem"
                href={opt.href}
                onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-2.5 text-left transition-colors duration-150 hover:bg-[var(--bg-teal-soft)] focus-visible:bg-[var(--bg-teal-soft)]"
              >
                <span className="block text-sm font-medium text-[var(--text-primary)]">{opt.label}</span>
                {opt.description && (
                  <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">
                    {opt.description}
                  </span>
                )}
              </Link>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
