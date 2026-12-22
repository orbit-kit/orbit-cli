import { appCall } from "../state/apptabs.ts";
import type { State } from "../state/state.ts";
import type { Ctx } from "./ctx.ts";

const GAP_MS = 8000;

const ACTIONS: Readonly<Record<string, string>> = {
  open: "Opening",
  back: "Going back",
  forward: "Going forward",
  reload: "Reloading the page",
  click: "Clicking",
  dblclick: "Double-clicking",
  fill: "Filling",
  type: "Typing in",
  press: "Pressing",
  select: "Choosing",
  check: "Ticking",
  uncheck: "Unticking",
  drag: "Dragging",
  upload: "Uploading",
  scroll: "Scrolling",
  find: "Looking for",
  search: "Searching for",
  tab: "Switching tab",
  form: "Filling the form",
  snapshot: "Reading the page",
  read: "Reading the page",
};

const TAB_VERBS = new Set(["list", "new", "active", "close", "clone"]);

const LAST: WeakMap<State, number> = new WeakMap();

function subject(name: string, argv: readonly string[]): string {
  const words = argv.filter((arg) => arg !== "" && !arg.startsWith("-"));
  if (name === "tab" && words.length > 0 && TAB_VERBS.has(words[0] as string)) return "";
  const word = words[0] ?? "";
  return word.length > 60 ? `${word.slice(0, 60)}…` : word;
}

export function sayGiven(ctx: Ctx): string {
  const given = ctx.options["say"];
  return typeof given === "string" ? given.trim() : "";
}

export async function narrate(ctx: Ctx, name: string, argv: string[]): Promise<void> {
  const state = ctx.state;
  if (!state) return;
  const explicit = sayGiven(ctx);
  const label = ACTIONS[name];
  if (explicit === "" && label === undefined) return;
  const now = Date.now();
  if (explicit === "" && now - (LAST.get(state) ?? 0) < GAP_MS) return;
  LAST.set(state, now);
  const word = subject(name, argv);
  const text = explicit !== "" ? explicit : word ? `${label} ${word}` : (label as string);
  if (state.endpoint === null) state.endpoint = await state.resolveEndpoint();
  await appCall(state, "agent.note", { text }, 3.0, null);
}
