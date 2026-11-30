import { NextResponse } from "next/server";
import { readFileSync } from "fs";
import { join } from "path";

export const dynamic = "force-static";

// Serve the service worker script from an API route so that
// Next.js response headers (Service-Worker-Allowed, Content-Type)
// are always applied — even when a reverse proxy sits in front.
export async function GET() {
  const swPath = join(process.cwd(), "public", "sw.js");
  const swContent = readFileSync(swPath, "utf-8");

  return new NextResponse(swContent, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Service-Worker-Allowed": "/",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
