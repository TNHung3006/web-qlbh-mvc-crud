"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

function hasIntersectionObserver(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.IntersectionObserver !== "undefined"
  );
}

export interface FadeInProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

export function FadeIn({
  children,
  className,
  delay = 0,
  y = 14,
}: FadeInProps) {
  const prefersReduced = useReducedMotion();
  const canObserve = hasIntersectionObserver();

  if (prefersReduced || !canObserve) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.34, delay, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerGridProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}

export function StaggerGrid({
  children,
  className,
  staggerDelay = 0.045,
}: StaggerGridProps) {
  const prefersReduced = useReducedMotion();
  const canObserve = hasIntersectionObserver();

  if (prefersReduced || !canObserve) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.08 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StaggerItemProps {
  children: React.ReactNode;
  className?: string;
}

export function StaggerItem({ children, className }: StaggerItemProps) {
  const prefersReduced = useReducedMotion();
  const canObserve = hasIntersectionObserver();

  if (prefersReduced || !canObserve) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.3, ease: EASE_OUT_EXPO },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export function PageTransition({ children, className }: PageTransitionProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface AnimatedNumberProps {
  value: number;
  formatter?: (n: number) => string;
  className?: string;
}

export function AnimatedNumber({
  value,
  formatter = (n) => Math.round(n).toLocaleString("vi-VN"),
  className,
}: AnimatedNumberProps) {
  const prefersReduced = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = React.useState<number>(safeTarget);
  const previousRef = React.useRef<number>(safeTarget);

  React.useEffect(() => {
    if (
      prefersReduced ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame === "undefined"
    ) {
      previousRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }

    const from = previousRef.current;
    if (from === safeTarget) return;

    const durationMs = 420;
    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (safeTarget - from) * eased);

      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick);
      } else {
        previousRef.current = safeTarget;
        setDisplay(safeTarget);
      }
    };

    frameId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frameId);
      previousRef.current = safeTarget;
    };
  }, [safeTarget, prefersReduced]);

  return (
    <span className={className ? `tabular-nums ${className}` : "tabular-nums"}>
      {formatter(display)}
    </span>
  );
}
