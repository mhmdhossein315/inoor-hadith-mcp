#!/usr/bin/env node
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./server.js";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function applyCors(res: ServerResponse): void {
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    res.setHeader(k, v);
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown, extraHeaders?: Record<string, string>): void {
  applyCors(res);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...(extraHeaders ?? {}),
  });
  res.end(JSON.stringify(body));
}

function ensureAcceptHeader(req: IncomingMessage): void {
  const accept = req.headers.accept ?? "";
  if (!accept.includes("application/json") || !accept.includes("text/event-stream")) {
    req.headers.accept = "application/json, text/event-stream";
  }
}

export function startHttpServer(
  port = Number(process.env.PORT || 3000),
  host = process.env.HOST || "0.0.0.0"
): Promise<Server> {
  const httpServer = createHttpServer(async (req, res) => {
    applyCors(res);

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`);
    const path = url.pathname;

    if (req.method === "GET" && (path === "/" || path === "/health")) {
      sendJson(res, 200, {
        name: "inoor-hadith-mcp",
        version: "1.0.0",
        transport: "streamable-http",
        endpoint: "/mcp",
        status: "ok",
      });
      return;
    }

    if (path === "/mcp" || (path === "/" && req.method === "POST")) {
      if (req.method !== "POST") {
        sendJson(
          res,
          405,
          {
            jsonrpc: "2.0",
            error: {
              code: -32000,
              message: "Method not allowed in stateless mode. Use POST /mcp.",
            },
            id: null,
          },
          { Allow: "POST, OPTIONS" }
        );
        return;
      }

      const mcpServer = createServer();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });

      try {
        ensureAcceptHeader(req);
        await mcpServer.connect(transport);
        await transport.handleRequest(req, res);
      } catch (err) {
        if (!res.headersSent) {
          sendJson(res, 500, {
            jsonrpc: "2.0",
            error: {
              code: -32603,
              message: err instanceof Error ? err.message : "Internal server error",
            },
            id: null,
          });
        }
      } finally {
        await mcpServer.close().catch(() => {});
      }
      return;
    }

    sendJson(res, 404, {
      error: "Not Found",
      message: "Use POST /mcp for MCP Streamable HTTP or GET /health for status.",
    });
  });

  return new Promise((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(port, host, () => {
      httpServer.off("error", reject);
      resolve(httpServer);
    });
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "0.0.0.0";
  startHttpServer(port, host)
    .then(() => {
      console.error(`inoor-hadith-mcp Streamable HTTP listening on http://${host}:${port}/mcp`);
    })
    .catch((err) => {
      console.error("Failed to start HTTP server:", err);
      process.exit(1);
    });
}
