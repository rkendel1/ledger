/**
 * Sample books for the public demo. Every record goes through Ledger's own functions, as the visitor,
 * so the demo's numbers obey the same rules as anyone's. Dates are relative to today.
 */
import { api } from "../feltkit/_generated/api.js";

type Call = (fn: any, args?: Record<string, unknown>) => Promise<any>;

export async function seedDemo(mutation: Call, query: Call, today: Date = new Date()) {
  const ago = (days: number) => new Date(today.getTime() - days * 86_400_000).toISOString().slice(0, 10);

  await mutation(api.org.setup, { legalName: "Harbor Studio LLC", baseCurrency: "USD", fiscalYearStartMonth: 1, salesTaxRateBp: 825 });
  const acct: Record<string, string> = {};
  for (const a of await query(api.accounts.list, {})) acct[a.number] = a.id;
  const checking = acct["1010"]!;

  const contact = (kind: "customer" | "vendor", name: string, account?: string) =>
    mutation(api.contacts.create, { kind, name, paymentTermsDays: 30, ...(account ? { defaultAccountId: acct[account] } : {}) });
  const customers = [await contact("customer", "Northwind Traders"), await contact("customer", "Blue Peak Coffee"), await contact("customer", "Aster Health")];
  const landlord = await contact("vendor", "Wharf Properties", "6500");
  const software = await contact("vendor", "Figma", "6600");
  await contact("vendor", "Staples", "6300");

  // Opening capital, so the bank balance starts positive.
  const capital = await mutation(api.journal.createDraft, {
    date: ago(180), description: "Owner investment",
    lines: [{ accountId: checking, debit: 2_500_000, credit: 0 }, { accountId: acct["3000"], debit: 0, credit: 2_500_000 }],
  });
  await mutation(api.journal.post, { id: capital });

  // Six months of invoices: most paid, one partly paid, one overdue, one open, one still a draft.
  const invoice = async (who: number, daysAgo: number, description: string, amountMinor: number, paidMinor: number | "full", issue = true) => {
    const customerId = customers[who];
    const id = await mutation(api.invoices.create, {
      customerId, issueDate: ago(daysAgo), dueDate: ago(daysAgo - 30),
      lines: [{ description, quantityMilli: 1000, unitPriceMinor: amountMinor, accountId: acct["4000"] }],
    });
    if (!issue) return;
    await mutation(api.invoices.issue, { id });
    const pay = paidMinor === "full" ? amountMinor : paidMinor;
    if (pay > 0) await mutation(api.payments.receive, { customerId, date: ago(Math.max(daysAgo - 20, 0)), amountMinor: pay, accountId: checking, applyTo: [{ documentId: id, amountMinor: pay }] });
  };
  await invoice(0, 165, "Brand identity", 820_000, "full");
  await invoice(1, 135, "Website design", 640_000, "full");
  await invoice(2, 105, "Product design sprint", 1_150_000, "full");
  await invoice(0, 78, "Design retainer", 720_000, "full");
  await invoice(1, 62, "Packaging design", 480_000, 200_000);
  await invoice(2, 48, "Research study", 560_000, 0);
  await invoice(0, 12, "Design retainer", 720_000, 0);
  await invoice(1, 2, "Menu redesign", 180_000, 0, false);

  // Rent bills paid for past months; one approved and one awaiting approval.
  const bill = async (vendorId: string, billNumber: string, daysAgo: number, description: string, amountMinor: number, account: string, state: "paid" | "approved" | "draft") => {
    const id = await mutation(api.bills.create, { vendorId, billNumber, billDate: ago(daysAgo), dueDate: ago(daysAgo - 20), lines: [{ description, accountId: acct[account], amountMinor }] });
    if (state === "draft") return;
    await mutation(api.bills.approve, { id });
    await mutation(api.bills.post, { id });
    if (state === "paid") await mutation(api.payments.pay, { vendorId, date: ago(daysAgo - 10), amountMinor, accountId: checking, applyTo: [{ documentId: id, amountMinor }] });
  };
  for (const [i, days] of [160, 130, 100, 70, 40].entries()) await bill(landlord, `WP-${101 + i}`, days, "Studio rent", 260_000, "6500", "paid");
  await bill(landlord, "WP-106", 10, "Studio rent", 260_000, "6500", "approved");
  await bill(software, "FIG-2291", 4, "Annual team plan", 216_000, "6600", "draft");

  const expense = async (daysAgo: number, description: string, amountMinor: number, account: string, approve = true) => {
    const id = await mutation(api.expenses.create, { date: ago(daysAgo), description, amountMinor, expenseAccountId: acct[account], paidFromAccountId: checking });
    if (approve) await mutation(api.expenses.approve, { id });
  };
  await expense(150, "Client dinner", 18_400, "6200");
  await expense(120, "Monitors", 92_900, "6300");
  await expense(95, "Trade show ads", 145_000, "6000");
  await expense(66, "Accountant fee", 85_000, "6400");
  await expense(33, "Freelance illustrator", 190_000, "5000");
  await expense(5, "Team lunch", 12_650, "6200", false);

  // A statement whose lines the bookkeeping rules can propose entries for (the review queue).
  const bank = await mutation(api.banking.createAccount, { name: "Business Checking", accountId: checking });
  const csv = ["Date,Description,Amount", `${ago(9)},STAPLES STORE 22,-48.10`, `${ago(7)},FIGMA MONTHLY,-45.00`, `${ago(5)},TEAM LUNCH HARBOR CAFE,-126.50`, `${ago(3)},CITY PARKING,-18.00`].join("\n");
  await mutation(api.banking.importStatement, { bankAccountId: bank, fileName: "statement.csv", csv: `${csv}\n` });
}
