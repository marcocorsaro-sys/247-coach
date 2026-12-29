// /.well-known/mcp.json: indirizzo fisso dove gli assistenti e i registri cercano il server MCP di un
// sito. Descrive il solo server pubblico dei risultati (/api/mcp/results, sola lettura, senza accesso);
// il connettore personale degli atleti non compare. Gli strumenti sono quelli veri di PUBLIC_TOOLS.
import { IS_AI_APP } from "@/lib/branding";
import { PUBLIC_TOOLS } from "@/lib/site/publicTools";

export const revalidate = 3600;

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS" };

export function OPTIONS() { return new Response(null, { status: 204, headers: CORS }); }
export function GET() {
  if (!IS_AI_APP) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "https://247coachai.com").replace(/\/$/, "");
  return Response.json({
    name: "247coachai-results",
    title: "24/7 Coach · IRONMAN results and race guide",
    description: "Read-only MCP server of 24/7 Coach: IRONMAN (2017-2026) and IRONMAN 70.3 (2022-2026) results, athlete careers, course comparisons and time conversion, plus upcoming races with registration status, entry prices, cut-off times, race-day weather and water temperature. 24/7 Coach is independent and not affiliated with The IRONMAN Group.",
    version: "1.0.0",
    website: `${base}/en`,
    documentation: `${base}/llms.txt`,
    servers: [{ url: `${base}/api/mcp/results`, transport: "streamable-http", authentication: { type: "none" } }],
    tools: PUBLIC_TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description })),
  }, { headers: { ...CORS, "Cache-Control": "public, max-age=3600" } });
}
