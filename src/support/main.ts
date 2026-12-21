import "./support.css";
import {
  MAX_AMOUNT,
  MIN_AMOUNT,
  PRESET_AMOUNTS,
  formatIban,
  parseAmount,
  paymentDetails,
  spayd,
  supportReference,
} from "./payment.ts";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const amountStep = byId("step-amount");
const transferStep = byId("step-transfer");
const thanksStep = byId("step-thanks");
const stepStatus = byId("step-status");
const presets = byId("amount-presets");
const customInput = byId<HTMLInputElement>("amount-custom");
const amountError = byId("amount-error");
const detailsList = byId("transfer-details");
const codeField = byId<HTMLInputElement>("payment-code");
const copyStatus = byId("copy-status");

let chosenAmount: number | null = null;

function showStep(step: HTMLElement, announcement: string) {
  for (const section of [amountStep, transferStep, thanksStep]) section.hidden = section !== step;
  stepStatus.textContent = announcement;
  step.querySelector("h2")?.setAttribute("tabindex", "-1");
  step.querySelector("h2")?.focus();
}

function chooseAmount(amount: number) {
  chosenAmount = amount;
  customInput.value = "";
  amountError.textContent = "";
  for (const button of presets.querySelectorAll("button"))
    button.setAttribute("aria-pressed", String(Number(button.dataset.amount) === amount));
}

for (const amount of PRESET_AMOUNTS) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button";
  button.dataset.amount = String(amount);
  button.setAttribute("aria-pressed", "false");
  button.textContent = `${amount} Kč`;
  button.addEventListener("click", () => chooseAmount(amount));
  presets.append(button);
}

customInput.addEventListener("input", () => {
  chosenAmount = null;
  amountError.textContent = "";
  for (const button of presets.querySelectorAll("button")) button.setAttribute("aria-pressed", "false");
});

function addDetail(label: string, value: string) {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.textContent = value;
  detailsList.append(term, description);
}

byId("amount-continue").addEventListener("click", () => {
  const amount = chosenAmount ?? parseAmount(customInput.value);
  if (amount === null) {
    amountError.textContent = `Choose an amount, or enter a whole number from ${MIN_AMOUNT} to ${MAX_AMOUNT.toLocaleString("en")}.`;
    return;
  }
  const details = paymentDetails(amount, supportReference(new Date()));
  detailsList.replaceChildren();
  addDetail("Account", formatIban(details.iban));
  addDetail("Account holder", details.holder);
  addDetail("Amount", `${details.amount} ${details.currency}`);
  addDetail("Variable symbol", details.variableSymbol);
  addDetail("Message", details.message);
  codeField.value = spayd(details);
  copyStatus.textContent = "";
  showStep(transferStep, "Step 2 of 3: transfer details");
});

byId("payment-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(codeField.value);
    copyStatus.textContent = "Copied.";
  } catch {
    codeField.select();
    copyStatus.textContent = "Select the text and copy it.";
  }
});

byId("transfer-back").addEventListener("click", () => showStep(amountStep, "Step 1 of 3: choose an amount"));
byId("transfer-sent").addEventListener("click", () => showStep(thanksStep, "Step 3 of 3: thank you"));

const signupForm = byId<HTMLFormElement>("signup-form");
const signupStatus = byId("signup-status");
const SIGNUP_MESSAGES: Record<string, string> = {
  email: "Enter a valid email address.",
  consent: "Tick the box to confirm you want one launch email.",
};

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  signupStatus.textContent = "";
  const email = byId<HTMLInputElement>("signup-email").value;
  const consent = byId<HTMLInputElement>("signup-consent").checked;
  try {
    const response = await fetch("/api/sync-signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, consent }),
    });
    if (response.status === 201) {
      signupStatus.textContent =
        "Thank you. In this test build your address is kept only in temporary memory.";
      signupForm.reset();
      return;
    }
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    signupStatus.textContent = SIGNUP_MESSAGES[body.error ?? ""] ?? "Sign-up is not available right now.";
  } catch {
    signupStatus.textContent = "Sign-up is not available right now.";
  }
});
