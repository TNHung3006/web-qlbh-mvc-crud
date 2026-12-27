"use client";

import * as React from "react";
import { AnimatePresence, motion, useScroll, useSpring } from "motion/react";
import { ArrowUp } from "lucide-react";

export function StorefrontChrome() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  const [showTop, setShowTop] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => {
      setShowTop(window.scrollY > 420);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      {/* Top scroll progress hairline */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX }}
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-teal-500 via-emerald-400 to-orange-500"
      />

      {/* Floating glass Back-to-Top button */}
      <AnimatePresence>
        {showTop && (
          <motion.button
            type="button"
            onClick={scrollToTop}
            aria-label="Quay lại đầu trang"
            initial={{ opacity: 0, y: 16, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.9 }}
            transition={{ duration: 0.2 }}
            className="glass-surface fixed bottom-6 right-5 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-teal-200/90 text-teal-800 shadow-lg shadow-teal-950/15 transition-transform hover:-translate-y-0.5 hover:border-primary hover:bg-white cursor-pointer"
          >
            <ArrowUp className="h-4.5 w-4.5" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}
