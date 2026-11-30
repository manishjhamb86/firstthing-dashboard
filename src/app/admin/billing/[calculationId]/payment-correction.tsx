"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/modal";
import { ErrorText } from "@/components/ui";
import { METHOD_LABEL, RECORDABLE_METHODS, type PaymentMethod } from "@/lib/payment";
import { removePayment, updatePayment } from "./invoice-actions";

type Payment = {
  id: string;
  amount: number;
  tdsAmount: number;
  method: string;
  utrNumber: string | null;
  chequeNumber: string | null;
  chequeDate: string | null;
  chequeBank: string | null;
  confirmedAsOf: string;
  reference: string | null;
};

/** Edit or remove a recorded payment — the main admin account only (2026-11-30). */
export function PaymentCorrection({ payment }: { payment: Payment }) {
  const router = useRouter();
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  const [amount, setAmount] = useState(String(payment.amount));
  const [tds, setTds] = useState(String(payment.tdsAmount));
  const [method, setMethod] = useState<PaymentMethod>(payment.method as PaymentMethod);
  const [received, setReceived] = useState(payment.confirmedAsOf.slice(0, 10));
  const [utr, setUtr] = useState(payment.utrNumber ?? "");
  const [chequeNumber, setChequeNumber] = useState(payment.chequeNumber ?? "");
  const [chequeDate, setChequeDate] = useState(payment.chequeDate?.slice(0, 10) ?? "");
  const [chequeBank, setChequeBank] = useState(payment.chequeBank ?? "");
  const [reference, setReference] = useState(payment.reference ?? "");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const close = () => { setOpen(null); setError(null); setReason(""); };
  const f = (id: string) => `pc-${id}-${payment.id}`;

  return (
    <span className="inline-flex gap-3 text-[12.5px] font-semibold">
      {payment.method !== "adjustment" && <button type="button" style={{ color: "var(--accent)" }} onClick={() => setOpen("edit")}>Edit</button>}
      <button type="button" style={{ color: "var(--bad-fg)" }} onClick={() => setOpen("remove")}>Remove</button>

      <Modal open={open === "edit"} onClose={close} title="Edit this payment">
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const r = await updatePayment({
                paymentId: payment.id, amount: Number(amount) || 0, tdsAmount: Number(tds) || 0, method, confirmedAsOf: received,
                utrNumber: utr, chequeNumber, chequeDate, chequeBank, reference, reason,
              });
              if (r.error) return setError(r.error);
              close();
              router.refresh();
            });
          }}
        >
          <label className="block" htmlFor={f("method")}><span className="lbl">Paid by</span>
            <select id={f("method")} className="field mt-1" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {RECORDABLE_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
            </select>
          </label>
          <label className="block" htmlFor={f("received")}><span className="lbl">Received on</span>
            <input id={f("received")} type="date" className="field mt-1" value={received} onChange={(e) => setReceived(e.target.value)} required />
          </label>
          <label className="block" htmlFor={f("amount")}><span className="lbl">Amount received (₹)</span>
            <input id={f("amount")} inputMode="decimal" className="field num mt-1" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="block" htmlFor={f("tds")}><span className="lbl">TDS deducted (₹)</span>
            <input id={f("tds")} inputMode="decimal" className="field num mt-1" value={tds} onChange={(e) => setTds(e.target.value)} />
          </label>
          {(method === "bank_transfer" || method === "upi") && (
            <label className="block sm:col-span-2" htmlFor={f("utr")}><span className="lbl">UTR / transaction reference</span>
              <input id={f("utr")} className="field mt-1" value={utr} onChange={(e) => setUtr(e.target.value)} />
            </label>
          )}
          {method === "cheque" && (
            <>
              <label className="block" htmlFor={f("cno")}><span className="lbl">Cheque number</span>
                <input id={f("cno")} className="field num mt-1" value={chequeNumber} onChange={(e) => setChequeNumber(e.target.value)} />
              </label>
              <label className="block" htmlFor={f("cdate")}><span className="lbl">Cheque date</span>
                <input id={f("cdate")} type="date" className="field mt-1" value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} />
              </label>
              <label className="block sm:col-span-2" htmlFor={f("cbank")}><span className="lbl">Bank</span>
                <input id={f("cbank")} className="field mt-1" value={chequeBank} onChange={(e) => setChequeBank(e.target.value)} />
              </label>
            </>
          )}
          <label className="block sm:col-span-2" htmlFor={f("ref")}><span className="lbl">Note (optional)</span>
            <input id={f("ref")} className="field mt-1" value={reference} onChange={(e) => setReference(e.target.value)} />
          </label>
          <label className="block sm:col-span-2" htmlFor={f("reason")}><span className="lbl">Why this is being changed</span>
            <input id={f("reason")} className="field mt-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The amount was entered wrong." required />
          </label>
          {error && <div className="sm:col-span-2"><ErrorText>{error}</ErrorText></div>}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
            <button type="button" className="btn-ghost btn-sm" onClick={close}>Cancel</button>
          </div>
        </form>
      </Modal>

      <Modal open={open === "remove"} onClose={close} title="Remove this payment">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const r = await removePayment({ paymentId: payment.id, reason });
              if (r.error) return setError(r.error);
              close();
              router.refresh();
            });
          }}
        >
          <p className="text-[13.5px]">
            ₹{payment.amount.toLocaleString("en-IN")}{payment.tdsAmount > 0 ? ` + TDS ₹${payment.tdsAmount.toLocaleString("en-IN")}` : ""} ·{" "}
            {METHOD_LABEL[payment.method as PaymentMethod] ?? payment.method} comes off the invoice
            {payment.method === "adjustment" ? ", and its matching entry comes off the other invoice" : ""}. If what remains no longer settles it, the invoice is unpaid again.
          </p>
          <label className="block" htmlFor={f("rreason")}><span className="lbl">Why it is being removed</span>
            <input id={f("rreason")} className="field mt-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Recorded by mistake." required />
          </label>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary btn-sm" disabled={pending}>{pending ? "Removing…" : "Remove payment"}</button>
            <button type="button" className="btn-ghost btn-sm" onClick={close}>Cancel</button>
          </div>
        </form>
      </Modal>
    </span>
  );
}
