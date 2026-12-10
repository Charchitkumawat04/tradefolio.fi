import { describe, expect, it } from "vitest";
import * as entry from "../src/index.ts";

// workerd treats every named export of the entry module as a handler; a non-handler export stops the runtime from starting.
describe("worker entry module", () => {
  it("exports only the default handler", () => {
    expect(Object.keys(entry)).toEqual(["default"]);
    expect(typeof entry.default.fetch).toBe("function");
    expect(typeof entry.default.scheduled).toBe("function");
  });
});
