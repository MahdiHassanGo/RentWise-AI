'use client';

import { motion, useScroll, useSpring } from 'framer-motion';
import type { ReactNode } from 'react';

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
      transition={{ duration: 0.42, delay, ease: ARCHITECT_EASE }}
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
        <motion.span
          key={`${word}-${index}`}
          className="inline-block"
          aria-hidden="true"
          initial={{ y: 16 }}
          animate={{ y: 0 }}
          transition={{
            duration: 0.42,
            delay: index * 0.03,
            ease: ARCHITECT_EASE,
          }}
        >
          {word}
          {index < words.length - 1 ? '\u00A0' : ''}
        </motion.span>
      ))}
    </h1>
  );
}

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
      initial={{ opacity: 1, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.46, ease: ARCHITECT_EASE }}
    >
      <h2 id={id} className={className}>
        {text}
      </h2>
      <motion.span
        aria-hidden="true"
        initial={{ scaleX: 0.35 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 0.56, delay: 0.06, ease: ARCHITECT_EASE }}
        className="mt-1.5 block h-[2px] w-10 origin-left bg-[var(--brand-olive)]"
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
