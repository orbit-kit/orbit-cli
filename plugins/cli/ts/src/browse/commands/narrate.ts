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

const LAST: WeakMap<State, number> = new WeakMap();

function subject(argv: readonly string[]): string {
  const word = argv.find((arg) => arg !== "" && !arg.startsWith("-")) ?? "";
  return word.length > 60 ? `${word.slice(0, 60)}…` : word;
}

export async function narrate(ctx: Ctx, name: string, argv: string[]): Promise<void> {
  const label = ACTIONS[name];
  if (!label) return;
  const state = ctx.state;
  if (!state) return;
  const now = Date.now();
  if (now - (LAST.get(state) ?? 0) < GAP_MS) return;
  const word = subject(argv);
  const text = word ? `${label} ${word}` : label;
  LAST.set(state, now);
  if (state.endpoint === null) state.endpoint = await state.resolveEndpoint();
  await appCall(state, "agent.note", { text }, 3.0, null);
}
