import { describe, expect, it } from "vitest";
import { formatIban, parseAmount, paymentDetails, spayd, supportReference } from "../src/support/payment.ts";
import { handleSignup, signupError } from "../src/support/signup.ts";

describe("parseAmount", () => {
  it("accepts whole amounts in range, with spaces and a Kč suffix", () => {
    expect(parseAmount("150")).toBe(150);
    expect(parseAmount(" 150 ")).toBe(150);
    expect(parseAmount("150 Kč")).toBe(150);
    expect(parseAmount("150 kč")).toBe(150);
    expect(parseAmount("0050")).toBe(50);
    expect(parseAmount("20")).toBe(20);
    expect(parseAmount("10000")).toBe(10000);
  });

  it("rejects decimals, zero, negatives, out of range and empty input", () => {
    for (const input of ["", "  ", "0", "-50", "19", "10001", "12.5", "150.5", "150,5", "abc", "1e3"])
      expect(parseAmount(input), input).toBeNull();
  });
});

describe("formatIban", () => {
  it("groups by four with no trailing space", () => {
    expect(formatIban("CZ0000000000000000000000")).toBe("CZ00 0000 0000 0000 0000 0000");
    expect(formatIban("CZ6508000000192000145399")).toBe("CZ65 0800 0000 1920 0014 5399");
    expect(formatIban("AB12345")).toBe("AB12 345");
  });
});

describe("payment details", () => {
  it("builds the placeholder transfer", () => {
    expect(paymentDetails(100, "2612211234")).toEqual({
      iban: "CZ0000000000000000000000",
      holder: "Pageturn (placeholder)",
      amount: "100.00",
      currency: "CZK",
      message: "PAGETURN SUPPORT",
      variableSymbol: "2612211234",
    });
  });

  it("builds the QR-payment string in field order", () => {
    expect(spayd(paymentDetails(100, "2612211234"))).toBe(
      "SPD*1.0*ACC:CZ0000000000000000000000*AM:100.00*CC:CZK*MSG:PAGETURN SUPPORT*X-VS:2612211234",
    );
  });

  it("removes asterisks from the message", () => {
    const details = { ...paymentDetails(50, "1"), message: "A*B" };
    expect(spayd(details)).toBe("SPD*1.0*ACC:CZ0000000000000000000000*AM:50.00*CC:CZK*MSG:AB*X-VS:1");
  });

  it("makes a UTC variable symbol", () => {
    expect(supportReference(new Date("2026-12-21T12:34:56Z"))).toBe("2612211234");
    expect(supportReference(new Date("2027-01-02T03:04:00Z"))).toBe("2701020304");
  });
});

describe("signupError", () => {
  it("accepts a trimmed email with consent", () => {
    expect(signupError({ email: " a@b.cz ", consent: true })).toBeNull();
    expect(signupError({ email: `${"a".repeat(249)}@b.cz`, consent: true })).toBeNull();
  });

  it("flags a bad email first, then missing consent", () => {
    for (const email of ["", "a", "a@b", "a b@c.cz", "@b.cz", 5, null, `${"a".repeat(250)}@b.cz`])
      expect(signupError({ email, consent: true }), String(email)).toBe("email");
    expect(signupError({ email: "a@b.cz", consent: false })).toBe("consent");
    expect(signupError({ email: "a@b.cz", consent: "true" })).toBe("consent");
  });
});

describe("handleSignup", () => {
  const post = (body: string) => new Request("https://x.test/api/sync-signup", { method: "POST", body });
  const spyStore = () => {
    const added: string[] = [];
    return { added, add: (email: string) => void added.push(email) };
  };
  const valid = JSON.stringify({ email: " Reader@Example.CZ ", consent: true });

  it("answers 404 and stores nothing when the flag is off", async () => {
    const store = spyStore();
    for (const request of [post(valid), post("not json"), new Request("https://x.test/api/sync-signup")]) {
      const response = await handleSignup(request, false, store);
      expect(response.status).toBe(404);
      expect(await response.text()).toBe("Not found.");
    }
    expect(store.added).toEqual([]);
  });

  it("stores the normalised email and answers 201", async () => {
    const store = spyStore();
    const response = await handleSignup(post(valid), true, store);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ stored: "test" });
    expect(store.added).toEqual(["reader@example.cz"]);
  });

  it("answers 400 for a bad email, missing consent and a bad body", async () => {
    const store = spyStore();
    const badEmail = await handleSignup(post(JSON.stringify({ email: "nope", consent: true })), true, store);
    expect(badEmail.status).toBe(400);
    expect(await badEmail.json()).toEqual({ error: "email" });
    const noConsent = await handleSignup(post(JSON.stringify({ email: "a@b.cz" })), true, store);
    expect(noConsent.status).toBe(400);
    expect(await noConsent.json()).toEqual({ error: "consent" });
    for (const body of ["not json", "null", "5"]) {
      const badBody = await handleSignup(post(body), true, store);
      expect(badBody.status, body).toBe(400);
      expect(await badBody.json()).toEqual({ error: "body" });
    }
    expect(store.added).toEqual([]);
  });

  it("answers 405 to a GET", async () => {
    const store = spyStore();
    const response = await handleSignup(new Request("https://x.test/api/sync-signup"), true, store);
    expect(response.status).toBe(405);
    expect(store.added).toEqual([]);
  });
});
