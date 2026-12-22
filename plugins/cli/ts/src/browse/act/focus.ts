import type { Element, Page } from "../state/page.ts";

export const FOCUS_SHOW = `(el) => {
  const doc = el && el.ownerDocument ? el.ownerDocument : document;
  const win = doc.defaultView || window;
  if (!el || !el.isConnected || !el.getBoundingClientRect) return false;
  const rect = () => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
  };
  const first = rect();
  if (first.width <= 0 || first.height <= 0) return false;
  let box = doc.getElementById("__orbit_focus");
  const had = !!box && box.style.opacity !== "0";
  if (!box) {
    box = doc.createElement("div");
    box.id = "__orbit_focus";
    box.setAttribute("aria-hidden", "true");
    box.style.cssText = [
      "position:fixed",
      "pointer-events:none",
      "z-index:2147483647",
      "box-sizing:border-box",
      "border:3px solid #FFD60A",
      "border-radius:6px",
      "background:rgba(255,214,10,0.14)",
      "box-shadow:0 0 0 3px rgba(255,214,10,0.35),0 0 18px rgba(255,214,10,0.55)",
      "left:0px",
      "top:0px",
      "width:0px",
      "height:0px",
      "opacity:0",
      "will-change:left,top,width,height,opacity",
    ].join(";");
    (doc.documentElement || doc.body).appendChild(box);
  }
  const token = (win.__orbitFocusToken = (win.__orbitFocusToken || 0) + 1);
  if (win.__orbitFocusCleanup) {
    try { win.__orbitFocusCleanup(); } catch (e) {}
    win.__orbitFocusCleanup = null;
  }
  const glide = "left 380ms cubic-bezier(.22,.8,.24,1), top 380ms cubic-bezier(.22,.8,.24,1), width 300ms cubic-bezier(.22,.8,.24,1), height 300ms cubic-bezier(.22,.8,.24,1), opacity 160ms ease-out";
  const vw = win.innerWidth || doc.documentElement.clientWidth || 0;
  const vh = win.innerHeight || doc.documentElement.clientHeight || 0;
  const pad = 8;
  const visible = first.top >= pad && first.left >= pad && first.bottom <= vh - pad && first.right <= vw - pad;
  if (visible) {
    if (!had) {
      box.style.transition = "none";
      box.style.left = first.left + "px";
      box.style.top = first.top + "px";
      box.style.width = first.width + "px";
      box.style.height = first.height + "px";
      void box.offsetWidth;
      box.style.transition = "opacity 160ms ease-out";
      box.style.opacity = "1";
    } else {
      box.style.transition = glide;
      box.style.left = first.left + "px";
      box.style.top = first.top + "px";
      box.style.width = first.width + "px";
      box.style.height = first.height + "px";
      box.style.opacity = "1";
    }
    return true;
  }
  const reduced = win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.style.transition = "opacity 160ms ease-out";
  box.style.left = first.left + "px";
  box.style.top = first.top + "px";
  box.style.width = first.width + "px";
  box.style.height = first.height + "px";
  box.style.opacity = "1";
  try {
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center", inline: "nearest" });
  } catch (e) {}
  return new Promise((resolve) => {
    let finished = false;
    let frame = 0;
    let stable = 0;
    let last = rect();
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      win.__orbitFocusCleanup = null;
      if (win.__orbitFocusToken === token && el.isConnected) {
        const r = rect();
        box.style.transition = "opacity 160ms ease-out";
        box.style.left = r.left + "px";
        box.style.top = r.top + "px";
        box.style.width = r.width + "px";
        box.style.height = r.height + "px";
        box.style.opacity = "1";
      }
      resolve(true);
    };
    const timer = win.setTimeout(finish, 1800);
    win.__orbitFocusCleanup = finish;
    const tick = () => {
      if (finished) return;
      if (win.__orbitFocusToken !== token || !el.isConnected) {
        finish();
        return;
      }
      const r = rect();
      box.style.left = r.left + "px";
      box.style.top = r.top + "px";
      box.style.width = r.width + "px";
      box.style.height = r.height + "px";
      const still = Math.abs(r.left - last.left) < 1 && Math.abs(r.top - last.top) < 1 && Math.abs(r.width - last.width) < 1 && Math.abs(r.height - last.height) < 1;
      if (still) stable += 1;
      else stable = 0;
      last = r;
      frame += 1;
      if (stable >= 3 || frame >= 120) finish();
      else win.requestAnimationFrame(tick);
    };
    win.requestAnimationFrame(tick);
  });
}`;

export async function spotlight(page: Page, element: Element): Promise<boolean> {
  const shown = await page.call(FOCUS_SHOW, [element], { frame: element.frame, read: true });
  return shown === true;
}

export const FOCUS_CHAIN: ReadonlySet<string> = new Set([
  "click",
  "dblclick",
  "hover",
  "fill",
  "type",
  "press",
  "check",
  "uncheck",
  "select",
  "drag",
  "upload",
  "scroll",
  "scrollintoview",
  "download",
  "edit-cell",
  "fill-otp",
]);

export function focusChain(name: string, argv: string[]): { name: string; argv: string[] } | null {
  if (name !== "focus" || argv.length === 0) return null;
  const action = argv[0] as string;
  if (!FOCUS_CHAIN.has(action)) return null;
  if (action === "select" && argv.length < 3) return null;
  return { name: action, argv: argv.slice(1) };
}
