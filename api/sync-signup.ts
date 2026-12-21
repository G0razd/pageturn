import { featureOn } from "../src/features/flags";
import { handleSignup } from "../src/support/signupHandler";

export const config = { runtime: "edge" };

const TEST_STORE = new Set<string>();

const supportPageFlag = () =>
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITE_SUPPORT_PAGE;

export default function handler(request: Request): Promise<Response> {
  return handleSignup(request, featureOn(supportPageFlag()), TEST_STORE);
}
