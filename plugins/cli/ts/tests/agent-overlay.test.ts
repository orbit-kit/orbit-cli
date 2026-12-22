import { expect, test } from "bun:test";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import "./libc-loaded.ts";
import { cmdAsk, cmdSay } from "../src/browse/commands/agent.ts";
import { Ctx } from "../src/browse/commands/ctx.ts";
import { narrate } from "../src/browse/commands/narrate.ts";
import { SOCKET_FILE } from "../src/browse/daemon/announce.ts";
import { State } from "../src/browse/state/state.ts";

type SocketCall = { method: string; params: Record<string, unknown> };

async function startControlSocket(
  handler: (method: string, params: Record<string, unknown>) => { result?: unknown; error?: { code: string; message: string } },
): Promise<{ dir: string; calls: SocketCall[]; close: () => Promise<void> }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ardia-agent-"));
  const socketPath = path.join(dir, SOCKET_FILE);
  const calls: SocketCall[] = [];
  const sockets = new Set<net.Socket>();
  const server = net.createServer((conn) => {
    sockets.add(conn);
    conn.on("close", () => sockets.delete(conn));
    conn.on("error", () => {});
    let buf = "";
    conn.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      for (let nl = buf.indexOf("\n"); nl >= 0; nl = buf.indexOf("\n")) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        const msg = JSON.parse(line) as { id: number; method: string; params?: Record<string, unknown> };
        if (msg.method === "hello") {
          conn.write(`${JSON.stringify({ id: msg.id, result: { app: "Ardia", version: "0.2.50", protocol: 4, minClientProtocol: 4 } })}\n`);
          continue;
        }
        calls.push({ method: msg.method, params: msg.params ?? {} });
        const reply = handler(msg.method, msg.params ?? {});
        conn.write(`${JSON.stringify({ id: msg.id, ...reply })}\n`);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(socketPath, resolve));
  return {
    dir,
    calls,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      sockets.clear();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function makeCtx(dir: string, command: string): Ctx {
  const state = new State(
    { session: "agent-test", key: "", browseFd: null, noAutoDialog: false, pinTab: false, dataDir: dir },
    () => Promise.reject(new Error("unused")),
  );
  state.endpoint = { ws: "ws://127.0.0.1:9222/devtools/browser/1", source: "--port 9222", explicit: true, active: null, instance: "127.0.0.1:9222/devtools/browser/1" };
  return new Ctx(state, {}, process.cwd(), {}, null, command);
}

test("say puts one line in the window's overlay and says what it put there", async () => {
  const socket = await startControlSocket(() => ({ result: { noted: "Opening the docs" } }));
  try {
    const result = await cmdSay(makeCtx(socket.dir, "say"), ["Opening", "the", "docs"]);
    expect(socket.calls).toEqual([{ method: "agent.note", params: { text: "Opening the docs" } }]);
    expect(result.text).toContain("Opening the docs");
  } finally {
    await socket.close();
  }
});

test("say with nothing to say is a usage error, not a note", async () => {
  const socket = await startControlSocket(() => ({ result: {} }));
  try {
    await expect(cmdSay(makeCtx(socket.dir, "say"), ["  "])).rejects.toThrow(/Usage/);
    expect(socket.calls).toEqual([]);
  } finally {
    await socket.close();
  }
});

test("ask waits for the person and gives back the button they pressed", async () => {
  const socket = await startControlSocket(() => ({ result: { questionId: "ask-1", answer: "Ship it" } }));
  try {
    const result = await cmdAsk(makeCtx(socket.dir, "ask"), ["Ship", "it", "now", "--option", "Ship it", "--option", "Not yet"]);
    expect(socket.calls).toEqual([
      {
        method: "agent.ask",
        params: { question: "Ship it now", options: ["Ship it", "Not yet"] },
      },
    ]);
    expect(result.text).toContain("Ship it");
  } finally {
    await socket.close();
  }
});

test("ask with no buttons of its own offers the app's own two", async () => {
  const socket = await startControlSocket(() => ({ result: { questionId: "ask-2", answer: "Yes" } }));
  try {
    await cmdAsk(makeCtx(socket.dir, "ask"), ["Ready?"]);
    expect(socket.calls[0]?.params).toEqual({ question: "Ready?" });
    expect(socket.calls[0]?.params).not.toHaveProperty("options");
  } finally {
    await socket.close();
  }
});

test("the agent notes what it is doing at most every few seconds", async () => {
  const socket = await startControlSocket(() => ({ result: { noted: "ok" } }));
  try {
    const ctx = makeCtx(socket.dir, "click");
    await narrate(ctx, "click", ["#save"]);
    await narrate(ctx, "click", ["#cancel"]);
    expect(socket.calls.length).toBe(1);
    expect(socket.calls[0]).toEqual({ method: "agent.note", params: { text: "Clicking #save" } });
  } finally {
    await socket.close();
  }
});

test("the agent says nothing about the commands it has no words for", async () => {
  const socket = await startControlSocket(() => ({ result: {} }));
  try {
    await narrate(makeCtx(socket.dir, "wait"), "wait", ["#done"]);
    expect(socket.calls).toEqual([]);
  } finally {
    await socket.close();
  }
});

test("--say puts the given text in the overlay, even right after another note", async () => {
  const socket = await startControlSocket(() => ({ result: { noted: "ok" } }));
  try {
    await narrate(makeCtx(socket.dir, "click"), "click", ["#save"]);
    const withSay = (text: string) => {
      const ctx = makeCtx(socket.dir, "click");
      ctx.options["say"] = text;
      return ctx;
    };
    await narrate(withSay("Saving the form"), "click", ["#save"]);
    await narrate(withSay("Opening the dashboard"), "open", ["https://example.com/dash"]);
    expect(socket.calls).toEqual([
      { method: "agent.note", params: { text: "Clicking #save" } },
      { method: "agent.note", params: { text: "Saving the form" } },
      { method: "agent.note", params: { text: "Opening the dashboard" } },
    ]);
  } finally {
    await socket.close();
  }
});

test("--say works on commands that have no words of their own", async () => {
  const socket = await startControlSocket(() => ({ result: { noted: "ok" } }));
  try {
    const ctx = makeCtx(socket.dir, "wait");
    ctx.options["say"] = "Waiting for the page";
    await narrate(ctx, "wait", ["#done"]);
    expect(socket.calls).toEqual([{ method: "agent.note", params: { text: "Waiting for the page" } }]);
  } finally {
    await socket.close();
  }
});

test("switching the tab list does not read like a tab name", async () => {
  const socket = await startControlSocket(() => ({ result: { noted: "ok" } }));
  try {
    await narrate(makeCtx(socket.dir, "tab"), "tab", ["list"]);
    await narrate(makeCtx(socket.dir, "tab"), "tab", ["list"]);
    expect(socket.calls[0]).toEqual({ method: "agent.note", params: { text: "Switching tab" } });
  } finally {
    await socket.close();
  }
});
