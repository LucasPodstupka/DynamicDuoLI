"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { META_PIXEL_ID, isPixelExcludedPath, getViewContentPayload } from "../lib/meta-pixel";

function ensureFbq() {
  if (typeof window === "undefined") return;
  if (!window.fbq) {
    const n = function () {
      if (n.callMethod) n.callMethod.apply(n, arguments);
      else n.queue.push(arguments);
    };
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    window.fbq = n;
  }
  if (!window.__ddMetaPixelInit) {
    window.__ddMetaPixelInit = true;
    window.fbq("init", META_PIXEL_ID);
  }
}

export default function MetaPixel() {
  const pathname = usePathname();
  const excluded = isPixelExcludedPath(pathname);
  const lastTrackedRef = useRef(null);

  useEffect(() => {
    if (excluded || !pathname) return;
    if (lastTrackedRef.current === pathname) return;
    lastTrackedRef.current = pathname;

    ensureFbq();
    window.fbq("track", "PageView");

    const vc = getViewContentPayload(pathname);
    if (vc) window.fbq("track", "ViewContent", vc);
  }, [pathname, excluded]);

  if (excluded) return null;

  return (
    <>
      <Script
        id="meta-pixel-fbevents"
        src="https://connect.facebook.net/en_US/fbevents.js"
        strategy="afterInteractive"
      />
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
          alt=""
        />
      </noscript>
    </>
  );
}
