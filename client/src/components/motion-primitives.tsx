'use client';

import { motion } from 'framer-motion';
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
      initial={{ opacity: 1, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.36, delay, ease: ARCHITECT_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
