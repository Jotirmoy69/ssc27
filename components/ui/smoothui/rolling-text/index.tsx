"use client";

import { cn } from "@/lib/utils";
import { motion, useReducedMotion } from "motion/react";

export type RollingTextProps = {
  className?: string;
  /** Delay between each character, in seconds. */
  stagger?: number;
  text: string;
  /** Roll direction on enter. "up" enters from below. */
  direction?: "up" | "down";
};

/**
 * Per-character rolling text. Each letter rolls in from below (and rolls out
 * upward when unmounted inside an `AnimatePresence`).
 */
const RollingText = ({
  className,
  direction = "up",
  stagger = 0.035,
  text,
}: RollingTextProps) => {
  const reduce = Boolean(useReducedMotion());
  const from = direction === "up" ? "110%" : "-110%";
  const to = direction === "up" ? "-110%" : "110%";
  const chars = Array.from(text);

  return (
    <span
      aria-label={text}
      className={cn("inline-flex flex-wrap justify-center", className)}
      role="text"
    >
      {chars.map((char, index) => (
        <span
          aria-hidden="true"
          className="inline-block overflow-hidden pb-[0.15em] [perspective:400px]"
          // biome-ignore lint/suspicious/noArrayIndexKey: characters are positional
          key={index}
        >
          <motion.span
            animate={{ opacity: 1, rotateX: 0, y: 0 }}
            className="inline-block whitespace-pre"
            exit={
              reduce
                ? { opacity: 0, transition: { duration: 0.15 } }
                : {
                    opacity: 0,
                    rotateX: direction === "up" ? 60 : -60,
                    transition: {
                      delay: index * stagger * 0.6,
                      duration: 0.35,
                      ease: [0.645, 0.045, 0.355, 1],
                    },
                    y: to,
                  }
            }
            initial={
              reduce
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    rotateX: direction === "up" ? -60 : 60,
                    y: from,
                  }
            }
            transition={
              reduce
                ? { duration: 0.15 }
                : {
                    delay: index * stagger,
                    duration: 0.55,
                    ease: [0.23, 1, 0.32, 1],
                  }
            }
          >
            {char}
          </motion.span>
        </span>
      ))}
    </span>
  );
};

export default RollingText;
