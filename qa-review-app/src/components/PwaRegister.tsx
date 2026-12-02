"use client";

import { useEffect, useState } from "react";
import { Download, Share, X, MoreVertical } from "lucide-react";

declare global {
  interface Window {
    __deferredPwaPrompt?: any;
    __triggerPwaInstall?: () => void;
  }
}

export function PwaRegister() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // 1. Register Service Worker via API route
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      window.location.protocol === "https:"
    ) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/api/service-worker", { scope: "/" })
          .then((registration) => {
            console.log("[PWA] Service Worker registered:", registration.scope);
          })
          .catch((error) => {
            console.warn("[PWA] Service Worker registration failed:", error);
          });
      });
    }

    // 2. Check if already running in standalone mode (already installed)
    const isRunningStandalone =
      typeof window !== "undefined" &&
      (window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as any).standalone === true);

    setIsStandalone(isRunningStandalone);
    if (isRunningStandalone) return;

    // 3. Detect device
    const ua = typeof window !== "undefined" ? window.navigator.userAgent.toLowerCase() : "";
    const isIosDevice = /iphone|ipad|ipod/.test(ua);
    const isSafari = /safari/.test(ua) && !/chrome|crios|fxios/.test(ua);
    const isAndroidDevice = /android/.test(ua);
    const isMobile = isIosDevice || isAndroidDevice || /mobile/.test(ua);

    setIsIOS(isIosDevice && isSafari);
    setIsAndroid(isAndroidDevice);

    // 4. Listen for Chrome/Edge/Android beforeinstallprompt (only show popup on mobile)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      window.__deferredPwaPrompt = e;
      // Only show popup automatically on mobile; on desktop, let the user trigger it via browser UI
      if (isMobile) {
        setShowPrompt(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // Provide a global trigger so Navbar or buttons can invoke install prompt (mobile only)
    window.__triggerPwaInstall = () => {
      if (isMobile) {
        setShowPrompt(true);
      }
    };

    // Check if dismissed previously within the last 2 days
    const dismissedAt = localStorage.getItem("pwa_prompt_dismissed_at");
    let recentlyDismissed = false;
    if (dismissedAt) {
      const daysSinceDismiss = (Date.now() - parseInt(dismissedAt, 10)) / (1000 * 60 * 60 * 24);
      if (daysSinceDismiss < 2) {
        recentlyDismissed = true;
      }
    }

    // Show prompt on mobile after 2.5s if not already running in standalone and not recently dismissed
    if (isMobile && !recentlyDismissed) {
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 2500);
      return () => {
        clearTimeout(timer);
        window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      };
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    const prompt = deferredPrompt || window.__deferredPwaPrompt;
    if (prompt) {
      prompt.prompt();
      const { outcome } = await prompt.userChoice;
      console.log("[PWA] Install prompt outcome:", outcome);
      setDeferredPrompt(null);
      window.__deferredPwaPrompt = null;
      setShowPrompt(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem("pwa_prompt_dismissed_at", Date.now().toString());
    setShowPrompt(false);
  };

  if (!showPrompt || isStandalone) return null;

  const promptAvailable = Boolean(deferredPrompt || window.__deferredPwaPrompt);

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-50 animate-in slide-in-from-bottom-5 fade-in duration-300">
      <div className="bg-slate-900/95 dark:bg-gray-800/95 backdrop-blur-md text-white p-4 rounded-2xl shadow-2xl border border-indigo-500/40 flex items-start gap-3">
        <div className="p-2.5 bg-indigo-600 rounded-xl flex-shrink-0 text-white shadow-md shadow-indigo-600/30">
          <Download className="h-5 w-5" />
        </div>
        <div className="flex-1 pr-1">
          <h4 className="text-sm font-black text-white tracking-tight">Install QA Review App</h4>

          {isIOS ? (
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Tap the <Share className="h-3.5 w-3.5 inline mx-1 text-indigo-400" /> Share button in Safari, then tap{" "}
              <strong className="text-white">Add to Home Screen</strong>.
            </p>
          ) : promptAvailable ? (
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Install to your home screen for quick access and full mobile app experience.
            </p>
          ) : (
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              To install: tap the browser menu <MoreVertical className="h-3.5 w-3.5 inline mx-0.5 text-indigo-400" /> (three dots at top right) and select{" "}
              <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.
            </p>
          )}

          <div className="mt-3 flex items-center gap-2">
            {promptAvailable && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition-colors shadow-sm"
              >
                Install App
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg transition-colors"
            >
              {promptAvailable ? "Not Now" : "Got it"}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors flex-shrink-0"
          title="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
