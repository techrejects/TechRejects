import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";
import ts from "typescript";

const source = await readFile(new URL("../script.ts", import.meta.url), "utf8");
const code = ts.transpile(source, { target: ts.ScriptTarget.ES2022 });

test("reveals respect preference changes and cancel only reveal animations", () => {
  const dom = new JSDOM('<div class="reveal"></div>', { runScripts: "outside-only" });
  try {
    const { window } = dom;
    let reduced = true;
    let onChange: (() => void) | undefined;
    let callback: IntersectionObserverCallback | undefined;
    let disconnects = 0;
    const observed: Element[] = [];
    let cancelled = 0;
    let otherCancelled = 0;
    let animated = 0;
    window.matchMedia = () =>
      ({
        get matches() {
          return reduced;
        },
        addEventListener: (_name: string, handler: () => void) => {
          onChange = handler;
        },
      }) as unknown as MediaQueryList;
    Object.defineProperty(window.document, "getAnimations", {
      value: () => [
        {
          id: "section-reveal",
          cancel: () => {
            cancelled++;
          },
        },
        {
          id: "other",
          cancel: () => {
            otherCancelled++;
          },
        },
      ],
    });
    Object.defineProperty(window.Element.prototype, "animate", {
      value: () => {
        animated++;
      },
    });
    Object.defineProperty(window, "IntersectionObserver", {
      value: class {
        constructor(fn: IntersectionObserverCallback) {
          callback = fn;
        }
        observe(element: Element) {
          observed.push(element);
        }
        unobserve() {}
        disconnect() {
          disconnects++;
        }
      },
    });
    window.eval(code);
    assert.equal(observed.length, 0);
    reduced = false;
    assert.ok(onChange);
    onChange();
    assert.equal(observed.length, 1);
    assert.ok(callback);
    assert.ok(observed[0]);
    const observer = { unobserve: () => {} } as unknown as IntersectionObserver;
    callback(
      [{ isIntersecting: true, target: observed[0] } as IntersectionObserverEntry],
      observer,
    );
    assert.equal(animated, 1);
    reduced = true;
    onChange();
    assert.equal(disconnects, 1);
    assert.equal(cancelled, 2);
    assert.equal(otherCancelled, 0);
  } finally {
    dom.window.close();
  }
});
