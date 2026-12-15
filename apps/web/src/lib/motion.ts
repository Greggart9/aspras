import type { Transition, Variants } from "motion/react";

export const MOTION_DURATION = {
  instant: 0.08,
  fast: 0.12,
  standard: 0.18,
  moderate: 0.25,
  slow: 0.35,
  curtainCover: 0.21,
  curtainReveal: 0.27
} as const;

export const MOTION_EASE = {
  standard: [0.2, 0, 0, 1],
  enter: [0.16, 1, 0.3, 1],
  exit: [0.65, 0, 0.35, 1]
} as const;

export const pageEntranceTransition: Transition = {
  duration: MOTION_DURATION.moderate,
  ease: MOTION_EASE.enter
};

export const pageEntranceVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: pageEntranceTransition
  }
};

export const sectionRevealVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATION.slow,
      ease: MOTION_EASE.enter
    }
  }
};

export const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02
    }
  }
};

export const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATION.moderate,
      ease: MOTION_EASE.enter
    }
  }
};
