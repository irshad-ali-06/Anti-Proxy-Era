"use client";

/**
 * AttendanceShelf — Localized 2-book customization of ThreeUI's `AshenPress`
 * Canonical source: https://threeui.com/source-code/ashen-press.json
 *   - ashen-press.html SHA-256: 5fe2554e578acac5d55cb466a9564440e7767e38797981f8e829dfd2de0bc90f
 *   - AshenPress.tsx   SHA-256: 36b365f7a69223f1c3347bfcb3f2d1aa1ab20d30f2c31e5efb248e62ab4ddc90
 *   - threeui.css      SHA-256: efe4447139f1358dd8e9be68edf6fa46cbefbd1de423a4d6c439ca61d2c8eccf
 *
 * Serves the optimized 2-volume HTML scene from `/ashen-press/attendance-shelf.html`,
 * registers `/sw.js` for Cache-First 3D asset caching, shows an instant editorial loader
 * or cached repeat-visit snapshot until `SHELF_READY`, and unmounts completely inside portals.
 */

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Role } from "@/lib/types";
import "./threeui.css";

const SNAPSHOT_KEY_DESKTOP = "anti-proxy-shelf-snapshot-desktop-v1";
const SNAPSHOT_KEY_MOBILE = "anti-proxy-shelf-snapshot-mobile-v1";
const LOADER_FALLBACK_MS = 8000;

export type AttendanceShelfProps = {
  className?: string;
  style?: CSSProperties;
  onOpenLogin?: (role: Role) => void;
  onBookOpenChange?: (open: boolean) => void;
};

export function AttendanceShelf({
  className = "",
  style,
  onOpenLogin,
  onBookOpenChange,
}: AttendanceShelfProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [documentVisible, setDocumentVisible] = useState(
    () => typeof document === "undefined" || !document.hidden
  );
  const [hostVisible, setHostVisible] = useState(true);
  const [shelfReady, setShelfReady] = useState(false);
  const [iframeActive, setIframeActive] = useState(false);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [checkedCache, setCheckedCache] = useState(false);

  // Register dedicated static 3D asset Service Worker (`/sw.js`)
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => {
        // Ignore registration errors in restricted browser modes
      });
  }, []);

  // Hydrate instant repeat-visit JPEG snapshot first, then activate iframe on the next paint
  useEffect(() => {
    try {
      const isMobile = window.matchMedia("(max-width: 767px)").matches;
      const key = isMobile ? SNAPSHOT_KEY_MOBILE : SNAPSHOT_KEY_DESKTOP;
      const saved = window.localStorage.getItem(key);
      if (saved && saved.startsWith("data:image/jpeg")) {
        setSnapshot(saved);
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setCheckedCache(true);
    }
    const raf = window.requestAnimationFrame(() => {
      setIframeActive(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setHostVisible(entry?.isIntersecting ?? true);
      },
      { rootMargin: "80px" }
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const update = () => setDocumentVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  // Listen for SHELF_READY, SHELF_SNAPSHOT, OPEN_LOGIN, and BOOK_OPEN from the 3D iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== "object") return;

      if (data.type === "SHELF_READY") {
        setShelfReady(true);
      } else if (
        data.type === "SHELF_SNAPSHOT" &&
        typeof data.dataUrl === "string" &&
        data.dataUrl.startsWith("data:image/jpeg")
      ) {
        try {
          const key =
            data.layout === "mobile"
              ? SNAPSHOT_KEY_MOBILE
              : SNAPSHOT_KEY_DESKTOP;
          window.localStorage.setItem(key, data.dataUrl);
        } catch {
          // Ignore quota or privacy errors
        }
      } else if (
        data.type === "OPEN_LOGIN" &&
        (data.role === "teacher" || data.role === "student")
      ) {
        onOpenLogin?.(data.role);
      } else if (data.type === "BOOK_OPEN" && typeof data.open === "boolean") {
        onBookOpenChange?.(data.open);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [onOpenLogin, onBookOpenChange]);

  const mounted = hostVisible && documentVisible;

  // Reset ready flag if tab visibility remounts the iframe + 8s safety fallback
  useEffect(() => {
    if (!mounted) {
      setShelfReady(false);
      return undefined;
    }
    const fallbackTimer = window.setTimeout(() => {
      setShelfReady(true);
    }, LOADER_FALLBACK_MS);
    return () => window.clearTimeout(fallbackTimer);
  }, [mounted]);

  return (
    <div
      ref={hostRef}
      className={`threeui-background ashen-press${className ? ` ${className}` : ""}`}
      role="group"
      aria-label="Interactive Anti Proxy Era two-volume 3D book shelf"
      data-state={!mounted ? "paused" : shelfReady ? "ready" : "loading"}
      style={{
        position: "relative",
        overflow: "hidden",
        background: "#c6ae8e",
        pointerEvents: "auto",
        ...style,
      }}
    >
      {/* Live interactive Three.js r181 2-volume scene (starts right after first paint of snapshot/loader) */}
      {mounted && iframeActive ? (
        <iframe
          ref={iframeRef}
          title="Anti Proxy Era — Choose Your Volume"
          src="/ashen-press/attendance-shelf.html"
          sandbox="allow-scripts allow-same-origin"
          loading="eager"
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 1,
            display: "block",
            width: "100%",
            height: "100%",
            border: 0,
            background: "#c6ae8e",
            opacity: shelfReady ? 1 : 0,
            pointerEvents: shelfReady ? "auto" : "none",
            transition: "opacity 400ms ease-out",
          }}
        />
      ) : null}

      {/* Editorial loading layer / instant repeat-visit snapshot (sits BELOW z-40 login pills!) */}
      <div
        aria-hidden={shelfReady}
        className={`absolute inset-0 z-20 flex flex-col items-center justify-center transition-opacity duration-[420ms] ease-out ${
          shelfReady ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
        style={{
          background:
            "radial-gradient(ellipse at 50% 42%, #e8d8be 0%, #cfb898 58%, #bfa583 100%)",
        }}
      >
        {snapshot ? (
          /* Repeat visit: instant cached JPEG snapshot + subtle waking badge */
          <>
            <img
              src={snapshot}
              alt=""
              className="h-full w-full object-cover"
            />
            <div className="absolute bottom-22 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-full border border-[#241A12]/14 bg-[#F7F1E6]/90 px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-wide text-[#241A12]/80 shadow-sm backdrop-blur-md sm:bottom-24">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E3A5F]" />
              Waking 3D...
            </div>
          </>
        ) : checkedCache ? (
          /* First visit: two pulsing clothbound silhouettes on a thin oak shelf line */
          <div className="flex flex-col items-center px-6">
            <div className="relative flex items-end justify-center gap-8 sm:gap-14">
              {/* Volume I silhouette — Editorial Navy */}
              <div className="relative h-[168px] w-[112px] animate-pulse rounded-[3px] bg-gradient-to-br from-[#23436D] via-[#18304E] to-[#0E1C2F] shadow-[0_18px_36px_-12px_rgba(14,24,40,0.52)] sm:h-[224px] sm:w-[150px]">
                <span className="absolute inset-2.5 rounded-[2px] border border-[#EFE3C9]/28" />
                <span className="absolute left-0 inset-y-0 w-2 bg-black/25" />
                <span className="absolute inset-x-5 top-9 h-1.5 rounded-full bg-[#EFE3C9]/30" />
                <span className="absolute inset-x-7 top-13 h-1.5 rounded-full bg-[#EFE3C9]/20" />
                <span className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#EFE3C9]/30 sm:h-12 sm:w-12" />
              </div>

              {/* Volume II silhouette — Warm Deep Burgundy */}
              <div
                className="relative h-[168px] w-[112px] animate-pulse rounded-[3px] bg-gradient-to-br from-[#8B333E] via-[#66232B] to-[#341115] shadow-[0_18px_36px_-12px_rgba(40,12,16,0.52)] sm:h-[224px] sm:w-[150px]"
                style={{ animationDelay: "180ms" }}
              >
                <span className="absolute inset-2.5 rounded-[2px] border border-[#EFE3C9]/28" />
                <span className="absolute left-0 inset-y-0 w-2 bg-black/25" />
                <span className="absolute inset-x-5 top-9 h-1.5 rounded-full bg-[#EFE3C9]/30" />
                <span className="absolute inset-x-7 top-13 h-1.5 rounded-full bg-[#EFE3C9]/20" />
                <span className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#EFE3C9]/30 sm:h-12 sm:w-12" />
              </div>
            </div>

            {/* Thin oak shelf line */}
            <div className="h-[10px] w-[min(92vw,520px)] rounded-b-[2px] bg-gradient-to-b from-[#9B7247] via-[#7E5730] to-[#5B3D1F] shadow-[0_10px_22px_-8px_rgba(42,28,14,0.45)]" />

            {/* Clean monospace caption + thin progress track */}
            <p className="mt-6 font-mono text-xs font-medium tracking-[0.08em] text-[#241A12]/72">
              Preparing Anti Proxy Era...
            </p>
            <div className="relative mt-3 h-[2px] w-44 overflow-hidden rounded-full bg-[#241A12]/16">
              <span className="animate-loader-slide absolute inset-y-0 left-0 w-1/2 rounded-full bg-[#241A12]" />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
