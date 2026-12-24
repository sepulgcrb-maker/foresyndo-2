import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  Camera,
  Upload,
  FileSearch,
  Copy,
  Check,
  StopCircle,
  AlertTriangle,
  Sparkles,
  FileText,
  UserCheck,
  Calendar,
  Hash,
} from 'lucide-react';
import { ProjectInfo } from '../../types';
import { buildQRSignaturePayload, buildSignatureHash } from './QRSignature';
import { showToast } from './AppDialogHost';

interface QRVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectInfo;
}

interface ParsedQRResult {
  raw: string;
  status: 'valid' | 'tampered' | 'unknown';
  headline: string;
  detail: string;
  docRef?: string;
  role?: string;
  name?: string;
  signedAt?: string;
  encodedId?: string;
  computedId?: string;
  matchesProjectContract?: boolean;
}

function parseAndVerifyQRPayload(rawInput: string, contractNumber: string): ParsedQRResult {
  const raw = rawInput.trim();
  if (!raw) {
    return {
      raw: '',
      status: 'unknown',
      headline: 'Belum Ada Data QR',
      detail: 'Masukkan teks payload QR, unggah gambar QR, atau pindai langsung dengan kamera.',
    };
  }

  if (!raw.startsWith('FORESYNDO-TTD|')) {
    return {
      raw,
      status: 'unknown',
      headline: 'Format QR Tidak Dikenali',
      detail: 'Kode QR ini bukan tanda tangan digital resmi sistem proyek FORESYNDO (tidak diawali FORESYNDO-TTD).',
    };
  }

  const segments = raw.split('|');
  const dataMap: Record<string, string> = {};
  const payloadWithoutId: string[] = [];

  for (const seg of segments) {
    const colonIdx = seg.indexOf(':');
    if (colonIdx > 0) {
      const key = seg.slice(0, colonIdx).trim();
      const val = seg.slice(colonIdx + 1).trim();
      dataMap[key] = val;
      if (key !== 'ID') {
        payloadWithoutId.push(seg);
      }
    } else {
      payloadWithoutId.push(seg);
    }
  }

  const encodedId = dataMap['ID'] || '';
  const computedId = buildSignatureHash(payloadWithoutId.join('|'));
  const docRef = dataMap['DOK'];
  const role = dataMap['PERAN'];
  const name = dataMap['NAMA'];
  const signedAt = dataMap['TGL'];

  const cleanContract = (contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026').trim();
  const matchesProjectContract = Boolean(docRef && docRef.includes(cleanContract));

  if (!encodedId || encodedId !== computedId) {
    return {
      raw,
      status: 'tampered',
      headline: 'Peringatan: Checksum Tidak Cocok',
      detail:
        'Struktur payload FORESYNDO terdeteksi, tetapi kode verifikasi (ID) tidak sesuai dengan isi data. Dokumen kemungkinan telah dimodifikasi atau tersalin tidak lengkap.',
      docRef,
      role,
      name,
      signedAt,
      encodedId: encodedId || '(Tidak ada)',
      computedId,
      matchesProjectContract,
    };
  }

  return {
    raw,
    status: 'valid',
    headline: 'Tanda Tangan QR Sah & Terverifikasi',
    detail: matchesProjectContract
      ? 'Checksum kriptografi cocok dan nomor referensi terhubung langsung dengan kontrak aktif proyek ini.'
      : 'Checksum kriptografi cocok. Periksa nomor referensi dokumen apabila berasal dari arsip terpisah.',
    docRef,
    role,
    name,
    signedAt,
    encodedId,
    computedId,
    matchesProjectContract,
  };
}

export const QRVerificationModal: React.FC<QRVerificationModalProps> = ({
  isOpen,
  onClose,
  project,
}) => {
  const [mode, setMode] = useState<'paste' | 'upload' | 'camera'>('paste');
  const [inputText, setInputText] = useState('');
  const [result, setResult] = useState<ParsedQRResult | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const readerContainerId = 'foresyndo-qr-verifier-reader';

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors when modal unmounts
      }
      scannerRef.current = null;
    }
    setIsScanning(false);
  };

  useEffect(() => {
    if (!isOpen) {
      void stopCamera();
      setCameraError(null);
      return;
    }
    return () => {
      void stopCamera();
    };
  }, [isOpen]);

  useEffect(() => {
    if (mode !== 'camera') {
      void stopCamera();
    }
  }, [mode]);

  if (!isOpen) return null;

  const verifyString = (value: string) => {
    setInputText(value);
    const verified = parseAndVerifyQRPayload(value, project.contractNumber);
    setResult(verified);
    if (verified.status === 'valid') {
      showToast('Tanda tangan QR sah dan terverifikasi.', 'success');
    } else if (verified.status === 'tampered') {
      showToast('Peringatan: Checksum QR tidak cocok.', 'warning');
    } else if (value.trim()) {
      showToast('Format QR tidak dikenali sebagai tanda tangan resmi proyek.', 'error');
    }
  };

  const handleStartCamera = async () => {
    setCameraError(null);
    await stopCamera();
    try {
      const instance = new Html5Qrcode(readerContainerId);
      scannerRef.current = instance;
      setIsScanning(true);
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          verifyString(decodedText);
          void stopCamera();
        },
        () => {
          // Ignore frame decode misses
        }
      );
    } catch (err) {
      setIsScanning(false);
      setCameraError(
        err instanceof Error
          ? `Tidak dapat membuka kamera: ${err.message}. Gunakan tab Unggah Gambar atau Tempel Kode.`
          : 'Tidak dapat mengakses kamera perangkat. Gunakan tab Unggah Gambar atau Tempel Kode.'
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const tempScanner = new Html5Qrcode('foresyndo-qr-verifier-file-temp');
      const decodedText = await tempScanner.scanFile(file, true);
      tempScanner.clear();
      verifyString(decodedText);
    } catch {
      showToast('Kode QR tidak terbaca dari gambar. Pastikan gambar jelas dan tidak terpotong.', 'error');
    }
  };

  const handleSampleTest = (role: string, name: string) => {
    const sample = buildQRSignaturePayload({
      role,
      name,
      docRef: project.contractNumber || '001/SPK-KONS/FGI-BKS/XII/2026',
      signedAt: '2026-12-22',
    });
    verifyString(sample);
  };

  const handleCopyResult = async () => {
    if (!result) return;
    const summary = [
      `HASIL VERIFIKASI QR DOKUMEN - ${project.name}`,
      `Status: ${result.headline}`,
      `No. Referensi: ${result.docRef || '-'}`,
      `Penandatangan: ${result.name || '-'} (${result.role || '-'})`,
      `Tanggal: ${result.signedAt || '-'}`,
      `ID Checksum: ${result.encodedId || '-'}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      showToast('Ringkasan verifikasi disalin ke clipboard.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black tracking-tight">Verifikasi Keaslian Tanda Tangan QR</h2>
              <p className="text-[11px] text-slate-300">
                Validasi barcode QR dari PDF resmi proyek ({project.contractNumber})
              </p>
            </div>
          </div>
          <button
            onClick={async () => {
              await stopCamera();
              onClose();
            }}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="p-5 space-y-5">
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setMode('paste')}
              className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'paste'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileSearch className="w-4 h-4" />
              <span>Tempel Kode</span>
            </button>
            <button
              onClick={() => setMode('upload')}
              className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'upload'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>Unggah Gambar</span>
            </button>
            <button
              onClick={() => setMode('camera')}
              className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'camera'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>Scan Kamera</span>
            </button>
          </div>

          {/* Paste Mode */}
          {mode === 'paste' && (
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Tempel hasil pindaian teks QR dari PDF atau dokumen proyek:
              </label>
              <textarea
                rows={3}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Contoh: FORESYNDO-TTD|DOK:001/SPK-KONS/FGI-BKS/XII/2026|PERAN:Owner|NAMA:HASANUDIN|TGL:2026-12-22|ID:QR-..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Uji contoh:
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSampleTest('Owner', project.director || 'HASANUDIN')}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Owner
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSampleTest('Konsultan MK', project.consultantMK || 'Ir. SAEPUL ANWAR, MT')}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Konsultan MK
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSampleTest('Kontraktor Pelaksana', project.contractorProfile?.director || 'Ir. SUHADI')}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[11px] font-semibold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 cursor-pointer"
                  >
                    Kontraktor
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => verifyString(inputText)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-600/20 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verifikasi Sekarang</span>
                </button>
              </div>
            </div>
          )}

          {/* Upload Mode */}
          {mode === 'upload' && (
            <div className="space-y-3">
              <div id="foresyndo-qr-verifier-file-temp" className="hidden" />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-10 px-6 rounded-2xl border-2 border-dashed border-emerald-400/60 bg-emerald-50/50 dark:bg-emerald-950/20 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-center transition-colors cursor-pointer"
              >
                <Upload className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Klik untuk memilih screenshot / foto barcode QR dari PDF
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Mendukung format PNG, JPG, dan WebP. Pembacaan dilakukan langsung di perangkat Anda.
                </p>
              </button>
            </div>
          )}

          {/* Camera Mode */}
          {mode === 'camera' && (
            <div className="space-y-3">
              <div
                id={readerContainerId}
                className="w-full min-h-[240px] rounded-2xl overflow-hidden bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-400 text-xs"
              />
              {cameraError && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{cameraError}</span>
                </div>
              )}
              <div className="flex items-center justify-center gap-2">
                {!isScanning ? (
                  <button
                    type="button"
                    onClick={handleStartCamera}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Mulai Kamera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void stopCamera()}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <StopCircle className="w-4 h-4" />
                    <span>Hentikan Kamera</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Verification Result Card */}
          {result && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                result.status === 'valid'
                  ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700'
                  : result.status === 'tampered'
                  ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700'
                  : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {result.status === 'valid' ? (
                    <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : result.status === 'tampered' ? (
                    <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <h3
                      className={`text-sm font-black ${
                        result.status === 'valid'
                          ? 'text-emerald-900 dark:text-emerald-200'
                          : result.status === 'tampered'
                          ? 'text-amber-900 dark:text-amber-200'
                          : 'text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      {result.headline}
                    </h3>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {result.detail}
                    </p>
                  </div>
                </div>
                {result.status === 'valid' && (
                  <button
                    type="button"
                    onClick={handleCopyResult}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Disalin' : 'Salin'}</span>
                  </button>
                )}
              </div>

              {(result.docRef || result.name || result.role) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-xs">
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80">
                    <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <FileText className="w-3 h-3" /> Referensi Dokumen
                    </span>
                    <p className="font-bold text-slate-900 dark:text-white mt-0.5 break-all">
                      {result.docRef || '-'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80">
                    <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <UserCheck className="w-3 h-3" /> Penandatangan
                    </span>
                    <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                      {result.name || '-'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{result.role || '-'}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80">
                    <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Tanggal Pengesahan
                    </span>
                    <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                      {result.signedAt || 'Tercatat di sistem proyek'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/80">
                    <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <Hash className="w-3 h-3" /> Checksum Digital
                    </span>
                    <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      {result.encodedId || '-'}
                      {result.status === 'tampered' && result.computedId && (
                        <span className="block text-[10px] text-amber-700 dark:text-amber-300">
                          Seharusnya: {result.computedId}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
