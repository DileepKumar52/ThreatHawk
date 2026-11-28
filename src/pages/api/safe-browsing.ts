export const prerender = false;
import type { APIRoute } from "astro";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

export const POST: APIRoute = async ({ request }) => {
  try {
    let body: any;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const submittedURL = body?.url?.trim();
    if (!submittedURL) {
      return jsonResponse({ error: "A URL is required." }, 400);
    }

    if (submittedURL.length > 2048) {
      return jsonResponse({ error: "URL exceeds maximum permitted length (2048 characters)." }, 400);
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(submittedURL);
    } catch {
      return jsonResponse({ error: "The submitted URL is invalid." }, 400);
    }

    if (!["http:", "https:", "ftp:"].includes(parsedUrl.protocol)) {
      return jsonResponse({ error: "Only http, https, and ftp protocols are supported." }, 400);
    }

    // Safely retrieve API key across Cloudflare Workers runtime and Node.js environments
    let apiKey: string | undefined;

    // 1. Cloudflare Workers runtime (Astro 5+ / @astrojs/cloudflare v14+)
    try {
      // @ts-ignore
      const { env } = await import("cloudflare:workers");
      if (env && typeof env === "object" && "SAFE_BROWSING_API_KEY" in env) {
        apiKey = (env as any).SAFE_BROWSING_API_KEY;
      }
    } catch {
      // Not running in Cloudflare Workers runtime or module unavailable
    }

    // 2. Node.js environment fallback (for local development, build, or tests)
    if (!apiKey && typeof process !== "undefined" && process?.env) {
      apiKey = process.env.SAFE_BROWSING_API_KEY;
    }

    if (!apiKey) {
      console.warn("SAFE_BROWSING_API_KEY is not configured in Cloudflare environment secrets.");
      return jsonResponse({ error: "Safe Browsing is not configured." }, 500);
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const googleResponse = await fetch(
      `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client: { clientId: "threathawk", clientVersion: "1.0.0" },
          threatInfo: {
            threatTypes: [
              "MALWARE",
              "SOCIAL_ENGINEERING",
              "UNWANTED_SOFTWARE",
              "POTENTIALLY_HARMFUL_APPLICATION",
            ],
            platformTypes: ["ANY_PLATFORM"],
            threatEntryTypes: ["URL"],
            threatEntries: [{ url: submittedURL }],
          },
        }),
        signal: controller.signal,
      }
    );

    clearTimeout(timeoutId);

    if (!googleResponse.ok) {
      console.error("Google API responded with status:", googleResponse.status);
      return jsonResponse({ error: "Google Safe Browsing service unavailable." }, 502);
    }

    const googleData = await googleResponse.json();
    const matches = googleData.matches || [];

    return jsonResponse({
      checked: true,
      safe: matches.length === 0,
      matchCount: matches.length,
      threats: matches.map((match: any) => ({
        threatType: match.threatType,
        platformType: match.platformType,
        threatEntryType: match.threatEntryType,
        url: match.threat?.url || submittedURL,
      })),
    });
  } catch (error: any) {
    console.error("Safe Browsing handler error:", error);
    if (error?.name === "AbortError") {
      return jsonResponse({ error: "The Safe Browsing request timed out." }, 504);
    }
    return jsonResponse({ error: "The URL reputation check failed." }, 500);
  }
};

export const OPTIONS: APIRoute = async () => {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
};

export const ALL: APIRoute = async ({ request }) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  return new Response(JSON.stringify({ error: "Method not allowed. Use POST." }), {
    status: 405,
    headers: {
      "Content-Type": "application/json",
      "Allow": "POST, OPTIONS",
      ...CORS_HEADERS,
    },
  });
};
