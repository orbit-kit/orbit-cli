import { expect, test } from "bun:test";
import "./libc-loaded.ts";
import { FOCUS_CHAIN, FOCUS_SHOW, focusChain } from "../src/browse/act/focus.ts";

test("focus followed by an action chains into that action", () => {
  expect(focusChain("focus", ["click", "#save"])).toEqual({ name: "click", argv: ["#save"] });
  expect(focusChain("focus", ["fill", "#email", "me@example.com"])).toEqual({ name: "fill", argv: ["#email", "me@example.com"] });
  expect(focusChain("focus", ["type", "Search", "hello"])).toEqual({ name: "type", argv: ["Search", "hello"] });
});

test("focus alone is not a chain, so any element selector can be focused", () => {
  expect(focusChain("focus", ["#email"])).toBeNull();
  expect(focusChain("focus", ["select"])).toBeNull();
  expect(focusChain("focus", ["select", "#size", "Large"])).toEqual({ name: "select", argv: ["#size", "Large"] });
  expect(focusChain("focus", ["h1"])).toBeNull();
  expect(focusChain("focus", ["div.card"])).toBeNull();
  expect(focusChain("click", ["click"])).toBeNull();
});

test("every action that can follow focus is in the chain set", () => {
  for (const action of ["click", "dblclick", "hover", "fill", "type", "press", "check", "uncheck", "select", "drag", "upload", "scroll", "scrollintoview", "download", "edit-cell", "fill-otp"]) {
    expect(FOCUS_CHAIN.has(action)).toBe(true);
  }
});

test("the focus highlight is yellow and smooth-scrolls to the target", () => {
  expect(FOCUS_SHOW).toContain("#FFD60A");
  expect(FOCUS_SHOW).toContain("scrollIntoView");
  expect(FOCUS_SHOW).toContain("behavior: reduced ? \"auto\" : \"smooth\"");
  expect(FOCUS_SHOW).toContain("__orbit_focus");
});
