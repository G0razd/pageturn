const MAX_EMAIL_LENGTH = 254;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export type SignupError = "email" | "consent";

export function signupError(input: { email: unknown; consent: unknown }): SignupError | null {
  if (typeof input.email !== "string") return "email";
  const email = input.email.trim();
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_SHAPE.test(email)) return "email";
  return input.consent === true ? null : "consent";
}

export type SignupStore = { add(email: string): void };

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

async function readBody(request: Request): Promise<{ email: unknown; consent: unknown } | null> {
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null) return null;
    return body as { email: unknown; consent: unknown };
  } catch {
    return null;
  }
}

export async function handleSignup(
  request: Request,
  enabled: boolean,
  store: SignupStore,
): Promise<Response> {
  if (!enabled) {
    return new Response("Not found.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (request.method !== "POST") return json(405, { error: "method" });
  const body = await readBody(request);
  if (!body) return json(400, { error: "body" });
  const error = signupError(body);
  if (error) return json(400, { error });
  store.add((body.email as string).trim().toLowerCase());
  return json(201, { stored: "test" });
}
