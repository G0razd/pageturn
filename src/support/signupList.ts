interface SignupSettings {
  VITE_SIGN_UPS_URL?: string;
  VITE_OPERATOR_NAME?: string;
  VITE_OPERATOR_EMAIL?: string;
}

export interface SignupList {
  address: string;
  thanks: string;
  note: string | null;
}

const TEST_LIST: SignupList = {
  address: "/api/sync-signup",
  thanks: "Thank you. In this test build your address is kept only in temporary memory.",
  note: null,
};

export function signupList(settings: SignupSettings): SignupList {
  const service = settings.VITE_SIGN_UPS_URL?.replace(/[/]+$/, "");
  if (!service) return TEST_LIST;
  const { VITE_OPERATOR_NAME: name, VITE_OPERATOR_EMAIL: email } = settings;
  return {
    address: `${service}/v1/sign-ups`,
    thanks: "You are on the list. We will write once, when sync launches.",
    note:
      `${name} keeps your email address only to send you that one message, and then deletes the list. ` +
      `Against abuse it also keeps your IP address for at most 2 days, only as a hash. ` +
      `Neon and Vercel, US companies that run the service for us, store it in Frankfurt. ` +
      `To be taken off sooner, to get a copy or to complain, write to ${email}; ` +
      `you can also complain to your data protection authority.`,
  };
}

const PROBLEMS: Record<string, string> = {
  "too-many-requests": "Too many sign-ups came from your network. Try again in an hour.",
  "bad-request": "Your address was not saved. Check it for a typing mistake and try again.",
};

export const signupProblem = (error: string) =>
  PROBLEMS[error] ?? "Your address was not saved. Try again in a few minutes.";
