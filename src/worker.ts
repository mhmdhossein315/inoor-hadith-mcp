import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createServer } from "./server.js";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function withCors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return withCors(
    new Response(JSON.stringify(body), {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...(extraHeaders ?? {}),
      },
    })
  );
}

function normalizeAcceptRequest(request: Request): Request {
  const accept = request.headers.get("accept") ?? "";
  if (accept.includes("application/json") && accept.includes("text/event-stream")) {
    return request;
  }
  const headers = new Headers(request.headers);
  headers.set("accept", "application/json, text/event-stream");
  return new Request(request, { headers });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }));
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "GET" && (path === "/" || path === "/health")) {
      return jsonResponse({
        name: "inoor-hadith-mcp",
        version: "1.0.0",
        transport: "streamable-http",
        endpoint: "/mcp",
        status: "ok",
      });
    }

    if (path === "/mcp" || (path === "/" && request.method === "POST")) {
      if (request.method !== "POST") {
        return jsonResponse(
          {
            jsonrpc: "2.0",
            error: {
              code: -32000,
              message: "Method not allowed in stateless mode. Use POST /mcp.",
            },
            id: null,
          },
          405,
          { Allow: "POST, OPTIONS" }
        );
      }

      const server = createServer();
      const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });

      try {
        await server.connect(transport);
        const normalizedReq = normalizeAcceptRequest(request);
        const response = await transport.handleRequest(normalizedReq);
        return withCors(response);
      } catch (err) {
        return jsonResponse(
          {
            jsonrpc: "2.0",
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : "Internal server error",
            },
            id: null,
          },
          500
        );
      } finally {
        await server.close().catch(() => {});
      }
    }

    return jsonResponse(
      {
        error: "Not Found",
        message: "Use POST /mcp for MCP Streamable HTTP or GET /health for status.",
      },
      404
    );
  },
};
