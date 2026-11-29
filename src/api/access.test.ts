import { describe, expect, it, vi } from "vitest";
import { request } from "node:http";
import { createApiServer } from "./server.js";
import { loadConfig } from "../core/config.js";

describe("API access boundary", () => {
  it("rejects unrelated and opaque origins before approvals, settings or chat handlers", async () => {
    const factory = vi.fn(() => {
      throw new Error("Agent must not run");
    });
    const server = await createApiServer({ port: 0, agentFactory: factory }).start();
    const base = `http://127.0.0.1:${server.port}`;
    const model = loadConfig().model;
    try {
      for (const origin of ["https://untrusted.example", "null", "http://localhost:9999"]) {
        for (const path of ["/api/approvals", "/api/chat/model", "/api/settings", "/api/chat", "/api/health"]) {
          const response = await fetch(base + path, {
            method: "POST",
            headers: { Origin: origin, "Content-Type": "application/json" },
            body: JSON.stringify({ model: "must-not-change", message: "must-not-run" }),
          });
          expect(response.status).toBe(403);
          expect(response.headers.has("access-control-allow-origin")).toBe(false);
        }
        const preflight = await fetch(base + "/api/approvals", {
          method: "OPTIONS",
          headers: {
            Origin: origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
          },
        });
        expect(preflight.status).toBe(403);
      }
      expect(factory).not.toHaveBeenCalled();
      expect(loadConfig().model).toBe(model);
    } finally {
      await server.stop();
    }
  });

  it("preserves local native clients and same-origin browser access without wildcard CORS", async () => {
    const server = await createApiServer({ port: 0 }).start();
    const base = `http://127.0.0.1:${server.port}`;
    try {
      const native = await fetch(base + "/api/approvals");
      expect(native.status).toBe(200);
      expect(native.headers.has("access-control-allow-origin")).toBe(false);
      const sameOrigin = await fetch(base + "/api/approvals", { headers: { Origin: base } });
      expect(sameOrigin.status).toBe(200);
      expect(sameOrigin.headers.get("access-control-allow-origin")).toBe(base);
      expect(sameOrigin.headers.get("vary")).toBe("Origin");
      expect((await fetch(base + "/api/approvals", { method: "OPTIONS", headers: { Origin: base } })).status).toBe(204);
      expect((await fetch(base + "/api/approvals", { headers: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(403);
      const reboundStatus = await new Promise<number | undefined>((resolve, reject) => {
        const req = request(
          base + "/api/approvals",
          { headers: { Host: `untrusted.example:${server.port}` } },
          (res) => {
            res.resume();
            res.on("end", () => resolve(res.statusCode));
          },
        );
        req.on("error", reject);
        req.end();
      });
      expect(reboundStatus).toBe(403);
    } finally {
      await server.stop();
    }
  });

  it("requires bearer auth even for explicitly allowed cross-origin clients", async () => {
    const origin = "https://trusted.example";
    const server = await createApiServer({ port: 0, authToken: "test-token", allowedOrigins: [origin] }).start();
    const url = `http://127.0.0.1:${server.port}/api/approvals`;
    try {
      expect((await fetch(url, { headers: { Origin: origin } })).status).toBe(401);
      expect((await fetch(url, { headers: { Origin: origin, Authorization: "Bearer wrong" } })).status).toBe(401);
      const granted = await fetch(url, { headers: { Origin: origin, Authorization: "Bearer test-token" } });
      expect(granted.status).toBe(200);
      expect(granted.headers.get("access-control-allow-origin")).toBe(origin);
      expect((await fetch(url, { headers: { Authorization: "Bearer test-token" } })).status).toBe(200);
      expect(
        (await fetch(url, { headers: { Origin: "https://untrusted.example", Authorization: "Bearer test-token" } }))
          .status,
      ).toBe(403);
    } finally {
      await server.stop();
    }
  });

  it("refuses unauthenticated remote listeners and invalid origin configuration", () => {
    expect(() => createApiServer({ host: "0.0.0.0" })).toThrow("bearer token");
    expect(() => createApiServer({ allowedOrigins: ["https://trusted.example"] })).toThrow("bearer token");
    expect(() => createApiServer({ authToken: "token", allowedOrigins: ["https://trusted.example/path"] })).toThrow(
      "exact",
    );
    expect(() => createApiServer({ authToken: "token", allowedOrigins: ["*"] })).toThrow();
    expect(() => createApiServer({ host: "0.0.0.0", authToken: "token" })).not.toThrow();
  });
});
