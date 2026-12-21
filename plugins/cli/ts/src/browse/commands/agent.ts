import { Usage } from "../daemon-errors.ts";
import { Result } from "../daemon/render.ts";
import { appCall } from "../state/apptabs.ts";
import type { State } from "../state/state.ts";
import { Ctx } from "./ctx.ts";
import { register } from "./index.ts";
import { parse } from "./parse.ts";

export const SAY_USAGE = "ardia browse say <text>";
export const ASK_USAGE = "ardia browse ask <question> [--option <text>]...";

const ASK_TIMEOUT = 115.0;
const NOTE_TIMEOUT = 10.0;

async function appSocket(state: State): Promise<void> {
  if (state.endpoint !== null) return;
  state.endpoint = await state.resolveEndpoint();
}

export async function cmdSay(ctx: Ctx, argv: string[]): Promise<Result> {
  const text = argv.join(" ").trim();
  if (!text) throw new Usage(`Usage: ${SAY_USAGE}`);
  await appSocket(ctx.state);
  const reply = (await appCall(ctx.state, "agent.note", { text }, NOTE_TIMEOUT)) as Record<string, unknown>;
  const noted = typeof reply["noted"] === "string" ? (reply["noted"] as string) : text;
  return new Result({ noted }, `✓ ${noted}`);
}

export async function cmdAsk(ctx: Ctx, argv: string[]): Promise<Result> {
  const [options, args] = parse(argv, { "--option": "multi" });
  const question = args.join(" ").trim();
  if (!question) throw new Usage(`Usage: ${ASK_USAGE}`);
  const given = Array.isArray(options["option"])
    ? (options["option"] as string[]).map((one) => one.trim()).filter((one) => one !== "")
    : [];
  const params: Record<string, unknown> = { question };
  if (given.length > 0) params["options"] = given;
  await appSocket(ctx.state);
  const reply = (await appCall(ctx.state, "agent.ask", params, ASK_TIMEOUT)) as Record<string, unknown>;
  const answer = typeof reply["answer"] === "string" ? (reply["answer"] as string) : "";
  return new Result({ questionId: reply["questionId"] ?? null, question, answer }, `✓ ${answer}`);
}

register("say", cmdSay);
register("ask", cmdAsk);
