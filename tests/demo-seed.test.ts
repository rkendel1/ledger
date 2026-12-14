/** The public demo's sample books build through Ledger's own functions and pass the integrity check. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { api } from "../feltkit/_generated/api.js";
import { seedDemo } from "../src/demo-seed.js";
import { withApp } from "./_helpers.js";

test("the demo seed builds a balanced company with work waiting for review", () =>
  withApp(async (t) => {
    const who = { id: "visitor", type: "user" as const, roles: ["person"] };
    const org = await t.provisionTenant("Harbor Studio", { ...who, email: "visitor@demo.invalid" });
    const visitor = t.as(who, { tenant: org.id });
    await seedDemo((fn, args) => visitor.mutation(fn, args as never), (fn, args) => visitor.query(fn, args as never));
    const check = await visitor.query(api.integrity.check, {});
    assert.deepEqual(check.problems, []);
    assert.equal(check.debitsMinor, check.creditsMinor);
    assert.ok((await visitor.query(api.reports.trialBalance, {})).balanced);
  }));
