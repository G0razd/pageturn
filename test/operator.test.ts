import { describe, expect, it } from "vitest";
import { missingOperator } from "../src/features/operator.ts";

const service = "https://accounts.test";

describe("missingOperator", () => {
  it("asks for nothing while accounts and the sign-up list are off", () => {
    expect(missingOperator({})).toEqual([]);
    expect(missingOperator({ VITE_SYNC_URL: "", VITE_SIGN_UPS_URL: "" })).toEqual([]);
  });

  it("asks who runs Pageturn before accounts or the list can be built", () => {
    expect(missingOperator({ VITE_SYNC_URL: service })).toEqual([
      "VITE_OPERATOR_NAME",
      "VITE_OPERATOR_EMAIL",
    ]);
    expect(
      missingOperator({
        VITE_SIGN_UPS_URL: service,
        VITE_OPERATOR_NAME: "Jan Novák",
        VITE_OPERATOR_EMAIL: " ",
      }),
    ).toEqual(["VITE_OPERATOR_EMAIL"]);
  });

  it("is satisfied by a name and an e-mail", () => {
    expect(
      missingOperator({
        VITE_SYNC_URL: service,
        VITE_OPERATOR_NAME: "Jan Novák",
        VITE_OPERATOR_EMAIL: "jan@example.com",
      }),
    ).toEqual([]);
  });
});
