"use client";

import { FormEvent, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db, firebaseConfigured } from "@/lib/firebase";
import { Icon } from "@/components/Icons";
import { VerificationCertificate, type VerificationRecord } from "@/components/VerificationCertificate";

type Result = "idle" | "loading" | "found" | "missing" | "error" | "not-configured";

const types = [
  { id: "equipment", label: "Equipment Certification" },
  { id: "operator", label: "Operator Certification" },
  { id: "training", label: "Training Certification" },
  { id: "ndt", label: "NDT and GTI certificate Verification" },
] as const;

type Kind = (typeof types)[number]["id"];

function normalize(input: string) {
  // Accept GTI-IRC2633456 or IRC2633456, case-insensitive.
  return input.trim().toUpperCase().replace(/^GTI-/, "");
}

const fieldClass =
  "w-full rounded-xl border border-navy/15 bg-mist px-4 py-3.5 text-sm font-medium text-navy outline-none placeholder:text-[#8aa0ab] focus:border-sky focus:bg-white";

export function CertificateVerifyForm() {
  // Certificate-type selector only — a label, it does not filter the
  // live Firebase lookup. Default: Operator Certification.
  const [kind, setKind] = useState<Kind>("operator");
  const [code, setCode] = useState("");
  const [sticker, setSticker] = useState("");
  const [result, setResult] = useState<Result>("idle");
  const [record, setRecord] = useState<VerificationRecord | null>(null);

  async function lookup(certInput: string, stickerInput: string) {
    const certKey = normalize(certInput);
    const stickerKey = stickerInput.trim().toUpperCase();
    if (!certKey && !stickerKey) {
      setResult("missing");
      return;
    }
    if (!firebaseConfigured || !db) {
      setResult("not-configured");
      return;
    }
    setResult("loading");
    setRecord(null);
    try {
      const snap = await getDocs(collection(db, "records"));
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VerificationRecord, "id">) }));
      // Either field alone finds a record; if both are entered they must
      // match the SAME record.
      const matchesCert = (r: (typeof list)[number]) =>
        certKey ? normalize(String(r.certNo || "")) === certKey : true;
      const matchesSticker = (r: (typeof list)[number]) =>
        stickerKey ? String(r.stickerNo || "").trim().toUpperCase() === stickerKey : true;
      const found = list.find((r) => matchesCert(r) && matchesSticker(r)) || null;
      if (!found) {
        setResult("missing");
        return;
      }
      setRecord(found);
      setResult("found");
    } catch {
      setResult("error");
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void lookup(code, sticker);
  }

  // No deep link: opening /verification (with or without ?code=) shows an
  // empty form. Nothing is looked up until the person types the number
  // and taps Validate.

  return (
    <div>
      <div className="rounded-2xl border border-navy/10 bg-white p-6 shadow-sm sm:p-8">
        <h3 className="text-2xl font-bold tracking-tight text-navy">Certificate verification</h3>
        <p className="mt-2 text-sm leading-7 font-medium text-muted">
          Scan the QR code on a GTI card or certificate to open this page, then enter the certificate number
          and/or the sticker number below. This is a live lookup against the GTI card and certificate register —
          no login needed.
        </p>
        <form onSubmit={onSubmit} className="mt-6">
          <fieldset>
            <legend className="text-sm font-semibold text-navy">Certificate type</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {types.map((type) => {
                const selected = kind === type.id;
                return (
                  <button
                    key={type.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setKind(type.id)}
                    className={`rounded-lg border px-4 py-2.5 text-sm font-semibold transition ${
                      selected
                        ? "border-sky bg-sky-soft text-navy shadow-sm"
                        : "border-navy/15 bg-mist text-navy/80 hover:border-sky/40 hover:text-navy"
                    }`}
                  >
                    {type.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-navy">
                <Icon name="file" className="h-4 w-4 text-sky" />
                Certification / card number
              </span>
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="GTI-IRC2633456"
                className={fieldClass}
              />
            </label>
            <label>
              <span className="mb-2 flex items-center gap-2 text-sm font-semibold text-navy">
                <Icon name="badge" className="h-4 w-4 text-sky" />
                Sticker number
              </span>
              <input
                value={sticker}
                onChange={(event) => setSticker(event.target.value)}
                placeholder="ST-1180"
                className={fieldClass}
              />
            </label>
          </div>
          <div className="mt-4">
            <button
              type="submit"
              disabled={result === "loading"}
              className="shrink-0 rounded-lg bg-navy px-8 py-3.5 text-sm font-bold text-white transition hover:bg-navy-deep disabled:opacity-60"
            >
              {result === "loading" ? "Looking up…" : "Validate"}
            </button>
          </div>
        </form>

        {result === "missing" ? (
          <p className="mt-6 rounded-2xl border border-navy/10 bg-mist px-5 py-4 text-sm font-medium text-muted">
            No record matches that number in the GTI register. Check the characters and try again, or contact the
            duty desk at +966 50 962 4697 / info@gulftechnicalinspection.com.
          </p>
        ) : null}
        {result === "error" ? (
          <p className="mt-6 rounded-2xl border border-navy/10 bg-mist px-5 py-4 text-sm font-medium text-muted">
            The lookup could not reach the register. Check your connection and try again, or contact the duty desk.
          </p>
        ) : null}
        {result === "not-configured" ? (
          <p className="mt-6 rounded-2xl border border-navy/10 bg-mist px-5 py-4 text-sm font-medium text-muted">
            Verification is not connected yet. Please try again later or contact the duty desk.
          </p>
        ) : null}
      </div>

      {result === "found" && record ? (
        <div className="mt-6">
          <p className="mb-3 text-sm font-semibold text-navy">Validation Result:</p>
          <VerificationCertificate record={record} />
          <button
            type="button"
            onClick={() => window.print()}
            className="mt-4 rounded-lg bg-navy px-6 py-3 text-sm font-bold text-white transition hover:bg-navy-deep"
          >
            Print
          </button>
        </div>
      ) : null}
    </div>
  );
}
