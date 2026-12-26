"use client";

import { Qr } from "@/components/dashboard/Outputs";
import { fmtDate, isWelder, isEquipment, verificationCode, verificationUrl } from "@/lib/dashboard/store";

// The record shape stored in Firestore `records` (project gti-dashboard-86fc5).
// Photo is a downscaled data URL (or null); welder fields are '' on operator
// records. Model / Level was removed and is deliberately not part of this type.
export type VerificationRecord = {
  id: string;
  name: string;
  iqama: string;
  employeeNo: string;
  company: string;
  trade: string;
  certNo: string;
  stickerNo: string;
  referenceId: string;
  issueDate: string;
  expiryDate: string;
  examiner: string;
  city: string;
  status?: string;
  recordType?: string;
  photo: string | null;
  awsStandard?: string;
  testingWoNo?: string;
  symbolId?: string;
  weldingProcess?: string;
  welderType?: string;
  wpsNo?: string;
  pNo?: string;
  diaThickness?: string;
  rangeQualified?: string;
  testPosition?: string;
  positionsQualified?: string;
  electrodeClass?: string;
  fNo?: string;
  jointType?: string;
  testMethod?: string;
  placeOfIssue?: string;
  certificateCategory?: string;
  equipmentManufacturer?: string;
  equipmentModel?: string;
  equipmentSerial?: string;
  equipmentPlateId?: string;
  equipmentYear?: string;
  equipmentLocation?: string;
  referenceStandard?: string;
  validity?: string;
  verifiedBy?: string;
  certificatePdf: { name: string; dataUrl: string | null } | null;
};

function dashDate(iso: string) {
  // 30-11-2027, the format printed on the card.
  const d = fmtDate(iso);
  return d === "—" ? d : d.replaceAll("/", "-");
}

function statusOf(rec: VerificationRecord) {
  if (!rec.expiryDate) return "Valid";
  const expiry = new Date(rec.expiryDate + "T00:00:00");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  if (expiry < now) return "Expired";
  const daysLeft = Math.ceil((expiry.getTime() - now.getTime()) / 86400000);
  if (daysLeft <= 30) return "Expiring soon";
  return "Valid";
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function LogoImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} />
  );
}

/**
 * Public verification result — a clean GTI certificate card, in GTI's own
 * navy/sand design. This is what a QR scan lands on: photo, name, trade,
 * certificate number, expiry, examiner signature, QR and the accreditation
 * logos. It is NOT a copy of Inspectify's validation card (different
 * layout, colours and header; GTI shield and logos throughout).
 */
export function VerificationCertificate({ record }: { record: VerificationRecord }) {
  const welder = isWelder(record);
  const equipment = isEquipment(record);
  const status = statusOf(record);
  const code = verificationCode(record);
  const url = verificationUrl(record);
  const tradeLine = welder
    ? `Welder — ${record.weldingProcess || "—"}`
    : (record.trade || "").toUpperCase();

  const details: Array<[string, string]> = equipment
    ? [
        ["Client", record.company],
        ["Category", record.certificateCategory || "—"],
        ["Manufacturer", record.equipmentManufacturer || "—"],
        ["Model", record.equipmentModel || "—"],
        ["Serial No.", record.equipmentSerial || "—"],
        ["ID / Plate No.", record.equipmentPlateId || "—"],
        ["Year", record.equipmentYear || "—"],
        ["Location", record.equipmentLocation || "—"],
        ["Reference Standard", record.referenceStandard || "—"],
        ["Date of Inspection", fmtDate(record.issueDate)],
        ["Next Inspection", fmtDate(record.expiryDate)],
        ["Inspected By", record.examiner || "—"],
        ["Verified By", record.verifiedBy || "—"],
      ]
    : welder
    ? [
        ["Company", record.company],
        ["ID / Iqama No.", record.iqama],
        ["AWS Standard", record.awsStandard || "—"],
        ["Welding Process", record.weldingProcess || "—"],
        ["Test Position", record.testPosition || "—"],
        ["Positions Qualified", record.positionsQualified || "—"],
        ["WPS No.", record.wpsNo || "—"],
        ["Electrode Class", record.electrodeClass || "—"],
        ["Reference ID", record.referenceId || "—"],
        ["Date of Issue", fmtDate(record.issueDate)],
        ["Expiry Date", fmtDate(record.expiryDate)],
      ]
    : [
        ["Company", record.company],
        ["ID / Iqama No.", record.iqama],
        ["Employee No.", record.employeeNo || "—"],
        ["Reference ID", record.referenceId || "—"],
        ["Date of Issue", fmtDate(record.issueDate)],
        ["Expiry Date", fmtDate(record.expiryDate)],
        ["Examiner", record.examiner || "—"],
      ];

  return (
    <div className="overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-sm">
      {/* GTI header */}
      <div className="flex items-center justify-between gap-4 bg-navy px-6 py-5 sm:px-8">
        <div className="flex items-center gap-3">
          <LogoImg src="/card-logos/gti-shield.png" alt="GTI shield" className="h-11 w-11 object-contain" />
          <div>
            <p className="text-base font-bold leading-tight text-white sm:text-lg">Gulf Technical Inspection</p>
            <p className="mt-0.5 text-[11px] font-bold tracking-[0.28em] text-white/70 uppercase">
              Certificate Verification
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${
            status === "Valid" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-400/20 text-amber-300"
          }`}
        >
          {status === "Valid" ? "✓ Verified" : `✓ Verified — ${status}`}
        </span>
      </div>

      {/* Certificate body */}
      <div className="px-6 py-8 text-center sm:px-10">
        {equipment ? (
          <div className="mx-auto grid h-32 w-32 place-items-center rounded-2xl bg-navy text-3xl font-bold text-white">
            {initials(record.trade || record.name)}
          </div>
        ) : record.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={record.photo}
            alt={`Photo of ${record.name}`}
            className="mx-auto h-32 w-32 rounded-2xl border border-navy/10 object-cover"
          />
        ) : (
          <div className="mx-auto grid h-32 w-32 place-items-center rounded-2xl bg-navy text-3xl font-bold text-white">
            {initials(record.name)}
          </div>
        )}
        <p className="mt-5 text-xl font-bold tracking-wide text-navy uppercase sm:text-2xl">{equipment ? record.trade : record.name}</p>
        <p className="mt-3 text-sm font-medium text-muted">{equipment ? "equipment inspection certificate" : "has completed training session in"}</p>
        <p className="mt-1 text-lg font-bold tracking-wide text-navy uppercase">{tradeLine}</p>
        <p className="mt-4 text-sm font-medium text-muted">
          Certification number <span className="font-bold text-navy">{code}</span>
        </p>
        <p className="mt-1 text-sm font-medium text-muted">
          {equipment ? "next inspection on" : "will be expired on"}{" "}
          <span className={`font-bold ${status === "Expired" ? "text-red-700" : "text-navy"}`}>
            {dashDate(record.expiryDate)}
          </span>
        </p>
        {status === "Expired" ? (
          <p className="mx-auto mt-3 max-w-md rounded-lg border border-amber/30 bg-amber-soft px-4 py-2 text-xs font-semibold text-muted">
            This certificate has passed its expiry date. Contact the duty desk to check its current status.
          </p>
        ) : null}

        {/* Details */}
        <dl className="mx-auto mt-7 grid max-w-xl gap-x-6 gap-y-3 border-t border-navy/10 pt-6 text-left sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] font-bold tracking-[0.18em] text-sky uppercase">{label}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-navy">{value || "—"}</dd>
            </div>
          ))}
        </dl>

        {/* Signature + QR */}
        <div className="mx-auto mt-7 flex max-w-xl flex-wrap items-end justify-between gap-6 border-t border-navy/10 pt-6">
          <div className="text-left">
            <p className="font-serif text-2xl text-navy italic">{record.examiner || "—"}</p>
            <div className="mt-1 border-t border-navy/30 pt-1">
              <p className="text-xs font-bold text-navy">{record.examiner || "—"}</p>
              <p className="text-[11px] font-medium text-muted">Examiner</p>
            </div>
          </div>
          <div className="text-center">
            <Qr text={url} size={110} />
            <p className="mt-2 text-xs font-bold text-navy">{code}</p>
            <p className="text-[11px] font-medium text-muted">Scan to verify</p>
          </div>
        </div>
      </div>

      {/* Accreditation logos */}
      <div className="border-t border-navy/10 bg-mist px-6 py-4">
        <div className="flex flex-wrap items-center justify-center gap-5">
          <LogoImg src="/card-logos/iadc.png" alt="IADC" className="h-8 object-contain" />
          <LogoImg src="/card-logos/iaf.png" alt="IAF — International Accreditation Forum" className="h-8 object-contain" />
          <LogoImg src="/card-logos/ias.png" alt="IAS Accredited" className="h-8 object-contain" />
          <LogoImg src="/card-logos/leea.png" alt="LEEA" className="h-8 object-contain" />
          <LogoImg src="/card-logos/star.png" alt="Star logo" className="h-8 object-contain" />
        </div>
        <p className="mt-3 text-center text-[11px] font-medium text-muted">
          gulftechnicalinspection.com&nbsp;&nbsp;•&nbsp;&nbsp;info@gulftechnicalinspection.com&nbsp;&nbsp;•&nbsp;&nbsp;+966 50 962 4697
        </p>
      </div>
    </div>
  );
}
