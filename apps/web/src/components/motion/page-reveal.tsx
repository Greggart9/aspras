"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  MOTION_DURATION,
  MOTION_EASE,
  pageEntranceVariants,
  sectionRevealVariants,
  staggerContainerVariants,
  staggerItemVariants
} from "@/lib/motion";

export function PageReveal({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={pageEntranceVariants}
      className={cn("motion-reduce:opacity-100! motion-reduce:transform-none!", className)}
    >
      {children}
    </motion.div>
  );
}

export function SectionReveal({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: "some" }}
      variants={sectionRevealVariants}
      className={cn("motion-reduce:opacity-100! motion-reduce:transform-none!", className)}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGroup({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: "some" }}
      variants={staggerContainerVariants}
      className={cn("motion-reduce:opacity-100! motion-reduce:transform-none!", className)}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div variants={staggerItemVariants} className={cn("motion-reduce:opacity-100! motion-reduce:transform-none!", className)}>
      {children}
    </motion.div>
  );
}

export function DashboardContentTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <motion.div
      key={pathname}
      className="motion-reduce:opacity-100! motion-reduce:transform-none!"
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.enter }}
    >
      {children}
    </motion.div>
  );
}
