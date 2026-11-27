export const prerender = false;
import type { APIRoute } from "astro";

export const POST: APIRoute = async ({ request }) => {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const submittedURL = body?.url?.trim();
  if (!submittedURL) {
    return new Response(JSON.stringify({ error: "A URL is required." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    new URL(submittedURL);
  } catch {
    return new Response(JSON.stringify({ error: "The submitted URL is invalid." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const apiKey = process.env.SAFE_BROWSING_API_KEY;
  if (!apiKey) {
    console.error("SAFE_BROWSING_API_KEY is missing.");
    return new Response(JSON.stringify({ error: "Safe Browsing is not configured." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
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
      }
    );

    if (!googleResponse.ok) {
      const googleError = await googleResponse.text();
      console.error("Google Safe Browsing error:", googleError);
      return new Response(JSON.stringify({ error: "The reputation service returned an error." }), {
        status: 502,
        headers: { "Content-Type": "application/json" },
      });
    }

    const googleData = await googleResponse.json();
    const matches = googleData.matches || [];

    return new Response(
      JSON.stringify({
        checked: true,
        safe: matches.length === 0,
        matchCount: matches.length,
        threats: matches.map((match: any) => ({
          threatType: match.threatType,
          platformType: match.platformType,
          threatEntryType: match.threatEntryType,
          url: match.threat?.url || submittedURL,
        })),
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  } catch (error) {
    console.error("Safe Browsing function error:", error);
    return new Response(JSON.stringify({ error: "The URL reputation check failed." }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};

export const OPTIONS: APIRoute = async () => {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
};
