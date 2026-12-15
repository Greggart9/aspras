"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { MOTION_DURATION, MOTION_EASE } from "@/lib/motion";

type CurtainPhase = "idle" | "covering" | "holding" | "revealing";
type Destination = { href: string; replace?: boolean; scroll?: boolean };

const NavigationTransitionContext = createContext<(destination: Destination) => boolean>(() => false);

export function useNavigationTransition() {
  return useContext(NavigationTransitionContext);
}

function isPortalSubroute(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const COVER_DURATION_MS = MOTION_DURATION.curtainCover * 1000;
const REVEAL_DURATION_MS = MOTION_DURATION.curtainReveal * 1000;
const MAX_HOLD_TIMEOUT_MS = 2500;

export function NavigationTransitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [phase, setPhase] = useState<CurtainPhase>("idle");
  const phaseRef = useRef<CurtainPhase>("idle");
  const pending = useRef<Destination | null>(null);
  const origin = useRef(pathname);
  const timer = useRef<number | undefined>(undefined);

  const updatePhase = useCallback((next: CurtainPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const cancel = useCallback(() => {
    window.clearTimeout(timer.current);
    pending.current = null;
    updatePhase("idle");
  }, [updatePhase]);

  const reveal = useCallback(() => {
    window.clearTimeout(timer.current);
    pending.current = null;
    updatePhase("revealing");
    timer.current = window.setTimeout(cancel, REVEAL_DURATION_MS);
  }, [cancel, updatePhase]);

  const navigate = useCallback((destination: Destination) => {
    const { href, replace, scroll } = destination;
    const dispatch = replace ? router.replace : router.push;
    dispatch(href, { scroll });
  }, [router]);

  const startTransition = useCallback((destination: Destination) => {
    const target = new URL(destination.href, window.location.href);
    if (target.origin !== window.location.origin) return false;

    const staysInPortal = ["/dashboard", "/admin"].some(
      (base) => isPortalSubroute(pathname, base) && isPortalSubroute(target.pathname, base)
    );
    if (target.pathname === pathname || staysInPortal || target.pathname.startsWith("/api/") ||
        window.matchMedia(REDUCED_MOTION).matches) {
      if (phaseRef.current !== "idle") cancel();
      return false;
    }

    if (phaseRef.current === "covering") {
      pending.current = destination;
      return true;
    }
    if (phaseRef.current !== "idle") {
      cancel();
      return false;
    }

    pending.current = destination;
    origin.current = pathname;
    updatePhase("covering");
    timer.current = window.setTimeout(() => {
      const next = pending.current;
      pending.current = null;
      if (!next) return;
      updatePhase("holding");
      timer.current = window.setTimeout(reveal, MAX_HOLD_TIMEOUT_MS);
      navigate(next);
    }, COVER_DURATION_MS);
    return true;
  }, [cancel, navigate, pathname, reveal, updatePhase]);

  useEffect(() => {
    if (pathname === origin.current) return;
    if (phaseRef.current === "covering") cancel();
    if (phaseRef.current === "holding") reveal();
  }, [cancel, pathname, reveal]);

  useEffect(() => {
    const media = window.matchMedia(REDUCED_MOTION);
    const onMotionChange = () => {
      if (!media.matches || phaseRef.current === "idle") return;
      const next = pending.current;
      cancel();
      if (next) navigate(next);
    };

    window.addEventListener("popstate", cancel);
    media.addEventListener("change", onMotionChange);
    return () => {
      window.removeEventListener("popstate", cancel);
      media.removeEventListener("change", onMotionChange);
    };
  }, [cancel, navigate]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const covered = phase === "covering" || phase === "holding";
  return (
    <NavigationTransitionContext.Provider value={startTransition}>
      {children}
      {phase !== "idle" && (
        <motion.div
          aria-hidden="true"
          data-curtain-state={phase}
          initial={{ scaleY: 0 }}
          animate={{ scaleY: covered ? 1 : 0 }}
          transition={{
            duration: phase === "revealing" ? MOTION_DURATION.curtainReveal : MOTION_DURATION.curtainCover,
            ease: phase === "revealing" ? MOTION_EASE.enter : MOTION_EASE.exit
          }}
          style={{ transformOrigin: phase === "revealing" ? "top" : "bottom" }}
          className="pointer-events-none fixed inset-0 z-100 bg-primary will-change-transform motion-reduce:hidden"
        >
          {phase === "holding" && (
            <div className="absolute inset-x-0 top-0 h-0.5 bg-primary-foreground/20 opacity-100 transition-opacity delay-300 starting:opacity-0">
              <div className="h-full w-1/3 animate-pulse bg-primary-foreground/80" />
            </div>
          )}
        </motion.div>
      )}
    </NavigationTransitionContext.Provider>
  );
}
