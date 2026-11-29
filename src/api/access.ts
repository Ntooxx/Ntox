import type { IncomingMessage, ServerResponse } from "node:http";

export interface ApiAccessOptions {
  host: string;
  authToken: string;
  /** Exact origins, never wildcards. Cross-origin access requires bearer auth. */
  allowedOrigins?: string[];
}

const loopback = (host: string) => ["127.0.0.1", "localhost", "::1", "[::1]"].includes(host);
const addressHost = (host: string) => (host.includes(":") && !host.startsWith("[") ? `[${host}]` : host);

export function createApiAccess(options: ApiAccessOptions) {
  if (!loopback(options.host) && !options.authToken) {
    throw new Error("A bearer token is required when the API binds beyond loopback.");
  }
  const allowedOrigins = new Set(options.allowedOrigins ?? []);
  if (allowedOrigins.size && !options.authToken) throw new Error("Cross-origin API access requires a bearer token.");
  for (const origin of allowedOrigins) {
    const url = new URL(origin);
    if (origin.includes("*") || !["http:", "https:"].includes(url.protocol) || url.origin !== origin) {
      throw new Error("API origins must be exact HTTP(S) origins without paths or wildcards.");
    }
  }

  return (req: IncomingMessage, res: ServerResponse): boolean => {
    const reject = (status: number, error: string) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ error }));
      return false;
    };
    // Host validation also blocks DNS rebinding to an unauthenticated loopback API.
    const port = req.socket.localPort;
    const hosts = loopback(options.host)
      ? ["127.0.0.1", "localhost", "[::1]"]
      : [options.host, req.socket.localAddress ?? ""].filter((h) => h && h !== "0.0.0.0" && h !== "::");
    const authorities = new Set(
      hosts.flatMap((h) => {
        const name = addressHost(h).toLowerCase();
        return port === 80 ? [name, `${name}:80`] : [`${name}:${port}`];
      }),
    );
    const authority = req.headers.host?.toLowerCase();
    if (!authority || !authorities.has(authority)) return reject(403, "Untrusted API Host header");

    const origin = req.headers.origin;
    if (origin !== undefined) {
      if (origin !== new URL(`http://${authority}`).origin && !allowedOrigins.has(origin)) {
        return reject(403, "Untrusted API origin");
      }
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    } else if (req.headers["sec-fetch-site"] === "cross-site") {
      return reject(403, "Cross-site API request rejected");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return false;
    }
    // Health is public for local discovery; all other routes obey configured auth.
    if ((req.url || "/").split("?")[0] === "/api/health" && req.method === "GET") return true;
    if (options.authToken && req.headers.authorization !== `Bearer ${options.authToken}`) {
      return reject(401, "Unauthorized — send Authorization: Bearer <token>");
    }
    return true;
  };
}
