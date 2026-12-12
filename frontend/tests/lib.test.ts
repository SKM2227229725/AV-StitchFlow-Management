import { describe, expect, it } from "vitest";
import { dict } from "../lib/i18n";
import { errText, isValidMobile, STATUSES } from "../lib/api";

describe("i18n", () => {
  it("Hindi has every English key", () => expect(Object.keys(dict.hi).sort()).toEqual(Object.keys(dict.en).sort()));
  it("has a label for every status", () => STATUSES.forEach((s) => { expect(dict.en["s_" + s as keyof typeof dict.en]).toBeTruthy(); expect(dict.hi["s_" + s as keyof typeof dict.hi]).toBeTruthy(); }));
});
describe("helpers", () => {
  it("requires a country code", () => { expect(isValidMobile("+91 98765 43210")).toBe(true); expect(isValidMobile("9876543210")).toBe(false); expect(isValidMobile("+12")).toBe(false); });
  it("reads API errors", () => { expect(errText({ detail: "x" })).toBe("x"); expect(errText({ mobile: ["bad"] })).toBe("bad"); });
});
