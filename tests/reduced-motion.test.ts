import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";
import ts from "typescript";

const source: string = await readFile(new URL("../script.ts", import.meta.url), "utf8");
const code: string = ts.transpile(source, { target: ts.ScriptTarget.ES2022 });

test("reveals respect preference changes and cancel only reveal animations", () => {
  const dom: JSDOM = new JSDOM('<div class="reveal"></div>', { runScripts: "outside-only" });
  try {
    const { window } = dom;
    let reduced: boolean = true;
    let onChange: (() => void) | undefined;
    let callback: IntersectionObserverCallback | undefined;
    let disconnects: number = 0;
    const observed: Element[] = [];
    let cancelled: number = 0;
    let otherCancelled: number = 0;
    let animated: number = 0;
    window.matchMedia = () =>
      ({
        get matches(): boolean {
          return reduced;
        },
        addEventListener: (_name: string, handler: () => void): void => {
          onChange = handler;
        },
      }) as unknown as MediaQueryList;
    Object.defineProperty(window.document, "getAnimations", {
      value: () => [
        {
          id: "section-reveal",
          cancel: (): void => {
            cancelled++;
          },
        },
        {
          id: "other",
          cancel: (): void => {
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
        observe(element: Element): void {
          observed.push(element);
        }
        unobserve(): void {}
        disconnect(): void {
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
    const observer: IntersectionObserver = {
      unobserve: (): void => {},
    } as unknown as IntersectionObserver;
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
