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
import { signupError } from "./signup.ts";
import { signupList, signupProblem } from "./signupList.ts";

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

function clearAmountError() {
  amountError.textContent = "";
  customInput.removeAttribute("aria-invalid");
}

function chooseAmount(amount: number) {
  chosenAmount = amount;
  customInput.value = "";
  clearAmountError();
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
  clearAmountError();
  for (const button of presets.querySelectorAll("button")) button.setAttribute("aria-pressed", "false");
});

function addDetail(label: string, value: string) {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.textContent = value;
  detailsList.append(term, description);
}

byId("amount-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = chosenAmount ?? parseAmount(customInput.value);
  if (amount === null) {
    amountError.textContent = `Choose an amount, or enter a whole number from ${MIN_AMOUNT} to ${MAX_AMOUNT.toLocaleString("en")}.`;
    customInput.setAttribute("aria-invalid", "true");
    customInput.focus();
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

if (import.meta.env.VITE_SYNC_URL) {
  byId("signup-soon").hidden = true;
  byId("signup-ready").hidden = false;
}

const signupForm = byId<HTMLFormElement>("signup-form");
const signupStatus = byId("signup-status");
const signupEmail = byId<HTMLInputElement>("signup-email");
const signupConsent = byId<HTMLInputElement>("signup-consent");
const signupSubmit = byId<HTMLButtonElement>("signup-submit");
const SIGNUP_FIELDS: Record<string, { field: HTMLInputElement; message: string }> = {
  email: { field: signupEmail, message: "Enter a valid email address." },
  consent: { field: signupConsent, message: "Tick the box to confirm you want one launch email." },
};

const list = signupList({
  VITE_SIGN_UPS_URL: import.meta.env.VITE_SIGN_UPS_URL,
  VITE_OPERATOR_NAME: import.meta.env.VITE_OPERATOR_NAME,
  VITE_OPERATOR_EMAIL: import.meta.env.VITE_OPERATOR_EMAIL,
});
if (list.note) byId("signup-note").textContent = list.note;

async function sendSignup(): Promise<string | null> {
  const input = { email: signupEmail.value.trim(), consent: signupConsent.checked };
  const invalid = signupError(input);
  if (invalid) return invalid;
  try {
    const response = await fetch(list.address, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (response.ok) return null;
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    return body.error ?? "unavailable";
  } catch {
    return "unavailable";
  }
}

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (signupSubmit.disabled) return;
  signupSubmit.disabled = true;
  signupStatus.textContent = "";
  for (const { field } of Object.values(SIGNUP_FIELDS)) field.removeAttribute("aria-invalid");
  const error = await sendSignup();
  signupSubmit.disabled = false;
  if (error === null) {
    signupStatus.textContent = list.thanks;
    signupForm.reset();
    return;
  }
  const invalid = SIGNUP_FIELDS[error];
  signupStatus.textContent = invalid?.message ?? signupProblem(error);
  if (invalid) {
    invalid.field.setAttribute("aria-invalid", "true");
    invalid.field.focus();
  }
});
