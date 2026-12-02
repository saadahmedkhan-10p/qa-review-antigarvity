"use client";

import { useEffect, useState, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowUp, ArrowDown, Home } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getDashboardPath, Role } from "@/types/roles";

/**
 * Mobile-only floating quick navigation & scroll pill (Back, Home, Top, Bottom).
 * Positioned at bottom-left opposite the bottom-right AI ChatBot button so they never overlap,
 * and hidden on desktop (`sm:hidden`), print, and the login page.
 */
export function MobileQuickNav() {
    const { user } = useAuth();
    const pathname = usePathname();
    const router = useRouter();

    const [isScrollable, setIsScrollable] = useState(false);
    const [atTop, setAtTop] = useState(true);
    const [atBottom, setAtBottom] = useState(false);

    const roles: Role[] = user && Array.isArray(user.roles) ? user.roles : [];
    const dashboardPath = getDashboardPath(roles);
    const isHomePage = pathname === dashboardPath || pathname === "/dashboard";

    const updateScrollState = useCallback(() => {
        if (typeof window === "undefined") return;
        const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
        const viewportHeight = window.innerHeight;
        const docHeight = document.documentElement.scrollHeight;
        const maxScroll = Math.max(0, docHeight - viewportHeight);

        setIsScrollable(maxScroll > 140);
        setAtTop(scrollTop <= 40);
        setAtBottom(maxScroll > 0 && scrollTop >= maxScroll - 40);
    }, []);

    useEffect(() => {
        updateScrollState();

        window.addEventListener("scroll", updateScrollState, { passive: true });
        window.addEventListener("resize", updateScrollState, { passive: true });

        // Re-check after async content / tables / charts expand the page height
        const observer = new ResizeObserver(updateScrollState);
        observer.observe(document.body);

        const timer = setTimeout(updateScrollState, 350);

        return () => {
            window.removeEventListener("scroll", updateScrollState);
            window.removeEventListener("resize", updateScrollState);
            observer.disconnect();
            clearTimeout(timer);
        };
    }, [pathname, updateScrollState]);

    if (!user || pathname === "/") return null;

    // On the main dashboard when the page doesn't even scroll, no floating pill needed
    if (isHomePage && !isScrollable) return null;

    const handleBack = () => {
        if (typeof window !== "undefined" && window.history.length > 1) {
            router.back();
        } else {
            router.push(dashboardPath);
        }
    };

    const handleScrollTop = () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const handleScrollBottom = () => {
        window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: "smooth",
        });
    };

    return (
        <div
            className="sm:hidden print:hidden fixed bottom-6 left-4 z-40 flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-white/90 dark:bg-gray-900/90 backdrop-blur-md border border-gray-200/90 dark:border-gray-700/90 shadow-lg"
            aria-label="Mobile quick navigation"
        >
            {!isHomePage && (
                <>
                    <button
                        type="button"
                        onClick={handleBack}
                        aria-label="Go back"
                        title="Back"
                        className="p-2 rounded-full text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 active:scale-95 transition-all"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => router.push(dashboardPath)}
                        aria-label="Go to dashboard home"
                        title="Home"
                        className="p-2 rounded-full text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 active:scale-95 transition-all"
                    >
                        <Home className="h-4 w-4" />
                    </button>
                </>
            )}

            {!isHomePage && isScrollable && (
                <span className="w-px h-4 bg-gray-200 dark:bg-gray-700 mx-0.5" aria-hidden="true" />
            )}

            {isScrollable && (
                <>
                    <button
                        type="button"
                        onClick={handleScrollTop}
                        disabled={atTop}
                        aria-label="Scroll to top"
                        title="Move to top"
                        className="p-2 rounded-full text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 active:scale-95 transition-all disabled:opacity-30 disabled:pointer-events-none"
                    >
                        <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={handleScrollBottom}
                        disabled={atBottom}
                        aria-label="Scroll to bottom"
                        title="Move to bottom"
                        className="p-2 rounded-full text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 active:scale-95 transition-all disabled:opacity-30 disabled:pointer-events-none"
                    >
                        <ArrowDown className="h-4 w-4" />
                    </button>
                </>
            )}
        </div>
    );
}
