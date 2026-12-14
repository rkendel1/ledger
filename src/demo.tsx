/**
 * The public demo (`VITE_DEMO=true`): no sign-in screen. Each visitor silently gets a throwaway
 * account and a company of their own with sample books, so visitors cannot see or change each
 * other's data. The server's permissions are the same as ever.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useAuth, useFeltKit } from "@feltdb/feltkit/react";
import { seedDemo } from "./demo-seed";
import { Loading } from "./lib";

export const DEMO = import.meta.env.VITE_DEMO === "true";

/** The organization whose sample books are complete, so a reload reuses it and a half-built one is replaced. */
const READY = "ledger-demo-ready";

let preparing: Promise<void> | null = null;

async function prepare(client: any, signedIn: boolean, tenantId: string | undefined) {
  if (signedIn && tenantId && localStorage.getItem(READY) === tenantId) return;
  if (!signedIn) {
    const id = crypto.randomUUID();
    await client.signUp({ email: `visitor-${id}@demo.invalid`, password: `${crypto.randomUUID()}Aa1!`, name: "Demo visitor" });
  }
  const tenant = await client.createTenant("Harbor Studio");
  await seedDemo((fn, args) => client.mutation(fn, args), (fn, args) => client.query(fn, args));
  localStorage.setItem(READY, tenant.id);
}

export function DemoGate({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const client = useFeltKit();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (auth.loading || ready) return;
    // One preparation at a time, however often React runs this effect.
    preparing ??= prepare(client, Boolean(auth.user), auth.tenant?.id);
    preparing.then(
      () => setReady(true),
      (e: Error) => setError(e.message),
    );
  }, [auth.loading, auth.user, auth.tenant?.id, client, ready]);

  // Signed out (the session ended): start over with a new sample company.
  useEffect(() => {
    if (ready && !auth.loading && !auth.user) {
      preparing = null;
      setReady(false);
    }
  }, [ready, auth.loading, auth.user]);

  if (error) return <div className="centered"><p>The demo could not start: {error}</p><button onClick={() => location.reload()}>Try again</button></div>;
  if (!ready) return <div className="centered"><Loading /><p className="muted">Setting up your sample company…</p></div>;
  return <>{children}</>;
}
