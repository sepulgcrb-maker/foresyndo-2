import React from 'react';
import { QRCodeSVG } from 'qrcode.react';

export interface QRSignatureProps {
  /** Role or signatory label, e.g. "Owner", "Konsultan MK", "Kontraktor" */
  role: string;
  /** Signatory full name */
  name: string;
  /** Document reference or contract number */
  docRef?: string;
  /** Optional signing date/timestamp */
  signedAt?: string;
  /** Size in pixels for the QR SVG */
  size?: number;
  /** Compact mode hides the extra caption below the QR box */
  compact?: boolean;
  /** Optional override for the encoded QR payload */
  payload?: string;
  /** Optional label shown inside the tiny badge below the QR */
  badgeLabel?: string;
  /** Invert label styling for dark cards */
  dark?: boolean;
}

export function buildSignatureHash(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `QR-${(hash >>> 0).toString(36).toUpperCase().padStart(7, '0')}`;
}

export function buildQRSignaturePayload({
  role,
  name,
  docRef = '001/SPK-KONS/FGI-BKS/XII/2026',
  signedAt,
}: {
  role: string;
  name: string;
  docRef?: string;
  signedAt?: string;
}): string {
  const parts = [
    'FORESYNDO-TTD',
    `DOK:${docRef}`,
    `PERAN:${role}`,
    `NAMA:${name.trim()}`,
  ];
  if (signedAt) {
    parts.push(`TGL:${signedAt}`);
  }
  const code = buildSignatureHash(parts.join('|'));
  parts.push(`ID:${code}`);
  return parts.join('|');
}

export const QRSignature: React.FC<QRSignatureProps> = ({
  role,
  name,
  docRef = '001/SPK-KONS/FGI-BKS/XII/2026',
  signedAt,
  size = 58,
  compact = false,
  payload,
  badgeLabel = 'TTD QR Sah',
  dark = false,
}) => {
  const qrValue =
    payload ||
    buildQRSignaturePayload({
      role,
      name,
      docRef,
      signedAt,
    });
  const code = buildSignatureHash(qrValue);

  return (
    <div className="inline-flex flex-col items-center justify-center gap-1 select-none">
      <div className="p-1.5 bg-white rounded-lg border border-slate-200 shadow-xs inline-flex items-center justify-center">
        <QRCodeSVG
          value={qrValue}
          size={size}
          level="M"
          includeMargin={false}
          bgColor="#FFFFFF"
          fgColor="#0F172A"
        />
      </div>
      {!compact && (
        <div className="flex flex-col items-center leading-tight">
          <span
            className={`text-[9px] font-bold uppercase tracking-wide ${
              dark ? 'text-emerald-400' : 'text-emerald-700'
            }`}
          >
            {badgeLabel}
          </span>
          <span
            className={`text-[8px] font-mono ${
              dark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {code}
          </span>
        </div>
      )}
    </div>
  );
};
