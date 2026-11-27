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

export const POST: APIRoute = async ({ request, locals }) => {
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

  try {
    new URL(submittedURL);
  } catch {
    return jsonResponse({ error: "The submitted URL is invalid." }, 400);
  }

  // Support both Cloudflare Workers runtime env and Node.js process.env
  const apiKey =
    (locals as any)?.runtime?.env?.SAFE_BROWSING_API_KEY ||
    process.env.SAFE_BROWSING_API_KEY;

  if (!apiKey) {
    console.error("SAFE_BROWSING_API_KEY is missing from Cloudflare environment.");
    return jsonResponse({ error: "Safe Browsing is not configured." }, 500);
  }

  try {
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
      console.error("Google API responded with error:", googleResponse.status);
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
    console.error("Safe Browsing function error:", error);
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
