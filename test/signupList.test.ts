import { describe, expect, it } from "vitest";
import { signupList, signupProblem } from "../src/support/signupList.ts";

const settings = {
  VITE_SIGN_UPS_URL: "https://accounts.test/",
  VITE_OPERATOR_NAME: "Jan Novák",
  VITE_OPERATOR_EMAIL: "jan@example.com",
};

describe("signupList", () => {
  it("stays the test list, and says so, until an address is set", () => {
    const list = signupList({});
    expect(list.address).toBe("/api/sync-signup");
    expect(list.thanks).toContain("temporary memory");
    expect(list.note).toBeNull();
  });

  it("sends to the accounts service and names who keeps the address", () => {
    const list = signupList(settings);
    expect(list.address).toBe("https://accounts.test/v1/sign-ups");
    expect(list.thanks).not.toContain("temporary memory");
    expect(list.note).toContain("Jan Novák keeps your email address");
    expect(list.note).toContain("only as a hash");
    expect(list.note).toContain("write to jan@example.com");
  });
});

describe("signupProblem", () => {
  it("tells a full hour and a refused address from a failure", () => {
    expect(signupProblem("too-many-requests")).toContain("in an hour");
    expect(signupProblem("bad-request")).toContain("typing mistake");
    expect(signupProblem("unavailable")).toContain("was not saved");
  });
});
