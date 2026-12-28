import React, { useState, useEffect, useRef } from 'react';
import {
  DailyLog,
  UserRole,
  WeatherCondition,
  RolePermissions,
  ProjectInfo,
  HSEDataBundle,
  HSEInspectionItem,
  HSEInspectionType,
  HSESeverity,
} from '../../types';
import {
  ClipboardList,
  Plus,
  Sun,
  Cloud,
  CloudRain,
  Users,
  Calendar,
  Camera,
  FileText,
  RefreshCw,
  Loader2,
  MapPin,
  Upload,
  Trash2,
  ZoomIn,
  Image as ImageIcon,
  CheckCircle2,
  Sparkles,
  Download,
  Pencil,
  HardDrive,
  HardHat,
  X,
} from 'lucide-react';
import { ProgressCameraModal } from './ProgressCameraModal';
import { PhotoPreviewModal } from './PhotoPreviewModal';
import { SafeImage } from '../common/SafeImage';
import { INITIAL_PROJECT_INFO } from '../../data/initialData';
import { generateDailyLogsPDF } from '../../utils/exportEngine';
import { showToast, confirmAction } from '../common/AppDialogHost';
import {
  IMAGES_BUCKET,
  uploadFileToSupabaseStorage,
  uploadDataUrlToSupabaseStorage,
  isSupabaseStorageUrl,
} from '../../lib/supabaseStorage';
import { fetchRealtimeWeather, getSavedWeatherLocation } from '../../utils/weatherService';

interface DailyMonitoringProps {
  dailyLogs: DailyLog[];
  project?: ProjectInfo;
  userRole: UserRole;
  permissions?: RolePermissions;
  activeUserName?: string;
  onAddDailyLog: (log: Omit<DailyLog, 'id'>) => void;
  onUpdateDailyLog?: (log: DailyLog) => void;
  onDeleteDailyLog?: (id: string) => void;
  hseData?: HSEDataBundle;
  onQuickAddHSE?: (item: Omit<HSEInspectionItem, 'id'>) => void;
  onOpenHSETab?: () => void;
}

export const DailyMonitoring: React.FC<DailyMonitoringProps> = ({
  dailyLogs,
  project,
  userRole,
  permissions,
  activeUserName,
  onAddDailyLog,
  onUpdateDailyLog,
  onDeleteDailyLog,
  hseData,
  onQuickAddHSE,
  onOpenHSETab,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isQuickK3Open, setIsQuickK3Open] = useState(false);
  const [k3Type, setK3Type] = useState<HSEInspectionType>('Inspeksi APD');
  const [k3Title, setK3Title] = useState('');
  const [k3Location, setK3Location] = useState('Area Kerja Utama');
  const [k3Apd, setK3Apd] = useState('95');
  const [k3Severity, setK3Severity] = useState<HSESeverity>('Rendah');
  const [k3Desc, setK3Desc] = useState('');
  const todayStr = new Date().toISOString().split('T')[0];
  const todayK3Count = (hseData?.inspections || []).filter((i) => i.date === todayStr).length;
  const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);
  const [isFetchingWeather, setIsFetchingWeather] = useState(false);
  const [weatherInfo, setWeatherInfo] = useState<{
    temp?: number;
    humidity?: number;
    windSpeed?: number;
    windGusts?: number;
    precipitation?: number;
    rainChance?: number;
    condition?: WeatherCondition;
    label?: string;
    updatedAt?: string;
    error?: string;
  } | null>(null);

  // Photo Preview / Lightbox state
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    title: string;
    date: string;
    author: string;
    notes?: string;
  } | null>(null);

  // Direct file input ref for uploading from local storage inside form
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const defaultCreator =
    activeUserName ||
    (userRole === 'Konsultan'
      ? 'SAEPUL ANWAR (Konsultan MK)'
      : userRole === 'Kontraktor'
      ? 'EKO YULIANTO (Kontraktor Pelaksana)'
      : userRole === 'Owner' || userRole === 'Direktur'
      ? 'HASANUDIN (Direktur Utama PT. FORESYNDO GLOBAL INDONESIA)'
      : 'EKO YULIANTO');

  const [newLog, setNewLog] = useState<Omit<DailyLog, 'id'>>({
    date: new Date().toISOString().split('T')[0],
    weather: 'Cerah',
    workerCount: 45,
    mandorName: 'Mandor Suparno',
    activitySummary: '',
    volumeDone: '',
    photos: [],
    notes: '',
    createdBy: defaultCreator,
  });

  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [editingLog, setEditingLog] = useState<DailyLog | null>(null);

  // Allow Kontraktor, Konsultan Pengawas, Owner, and internal roles to input daily logs
  const canInput =
    permissions?.canInputDailyLog ??
    (userRole === 'Kontraktor' ||
      userRole === 'Konsultan' ||
      userRole === 'Owner' ||
      userRole === 'Site Manager' ||
      userRole === 'Direktur' ||
      userRole === 'Admin');

  const isPrivilegedRole =
    userRole === 'Owner' ||
    userRole === 'Direktur' ||
    userRole === 'Konsultan' ||
    userRole === 'Admin';

  const canManageLog = (log: DailyLog): boolean => {
    if (!canInput) return false;
    if (isPrivilegedRole) return true;
    const creator = (log.createdBy || '').toLowerCase();
    const active = (activeUserName || '').toLowerCase();
    const roleLower = userRole.toLowerCase();
    return (
      (active && creator.includes(active)) ||
      creator.includes(roleLower) ||
      creator.includes('kontraktor') ||
      creator.includes('site manager')
    );
  };

  const resetLogForm = () => {
    setEditingLog(null);
    setPhotoUrlInput('');
    setShowUrlInput(false);
    setNewLog({
      date: new Date().toISOString().split('T')[0],
      weather: 'Cerah',
      workerCount: 45,
      mandorName: 'Mandor Suparno',
      activitySummary: '',
      volumeDone: '',
      photos: [],
      notes: '',
      createdBy: defaultCreator,
    });
  };

  const handleOpenEditLog = (log: DailyLog) => {
    setEditingLog(log);
    setNewLog({
      date: log.date,
      weather: log.weather,
      workerCount: log.workerCount,
      mandorName: log.mandorName,
      activitySummary: log.activitySummary,
      volumeDone: log.volumeDone,
      photos: Array.isArray(log.photos) ? [...log.photos] : [],
      notes: log.notes || '',
      createdBy: log.createdBy,
    });
    setIsModalOpen(true);
    fetchJatitujuhWeather();
  };

  const handleConfirmDeleteLog = async (log: DailyLog) => {
    if (!onDeleteDailyLog) return;
    const confirmed = await confirmAction(
      `Hapus laporan harian tanggal ${log.date} (${log.workerCount} pekerja) dari sistem dan Supabase?`,
      {
        title: 'Hapus Laporan Harian',
        confirmLabel: 'Ya, Hapus Laporan',
        danger: true,
      }
    );
    if (!confirmed) return;
    onDeleteDailyLog(log.id);
    showToast('Laporan harian berhasil dihapus.', 'success');
  };

  // Fetch real-time weather telemetry via shared weatherService (Open-Meteo)
  const fetchJatitujuhWeather = async () => {
    setIsFetchingWeather(true);
    setWeatherInfo(null);
    try {
      const loc = getSavedWeatherLocation();
      const data = await fetchRealtimeWeather(loc, { force: true });
      setNewLog((prev) => ({ ...prev, weather: data.appCondition }));
      setWeatherInfo({
        temp: Math.round(data.temperature),
        humidity: data.humidity,
        windSpeed: Math.round(data.windSpeed),
        windGusts: Math.round(data.windGusts),
        precipitation: data.precipitation,
        rainChance: data.rainChanceNow,
        condition: data.appCondition,
        label: data.conditionLabel,
        updatedAt: data.lastUpdatedWIB,
      });
    } catch (err) {
      console.warn('Weather fetch notice:', err);
      setWeatherInfo({ error: 'Gagal memuat cuaca otomatis (Gunakan opsi manual)' });
    } finally {
      setIsFetchingWeather(false);
    }
  };

  const isRainRiskActive = Boolean(
    weatherInfo &&
      (weatherInfo.condition === 'Hujan Gerimis' ||
        weatherInfo.condition === 'Hujan Lebat' ||
        (weatherInfo.rainChance ?? 0) >= 60 ||
        (weatherInfo.precipitation ?? 0) > 0.2)
  );

  const handleAppendRainDelayNote = () => {
    if (!weatherInfo) return;
    const stamp = weatherInfo.updatedAt || new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    const noteText = `[RAIN DELAY OTOMATIS - ${stamp}] Kondisi: ${weatherInfo.label || weatherInfo.condition} | Suhu: ${weatherInfo.temp ?? '-'}°C | Curah hujan: ${weatherInfo.precipitation ?? 0} mm/jam | Peluang hujan: ${weatherInfo.rainChance ?? 0}% | Angin: ${weatherInfo.windSpeed ?? '-'} km/j (gust ${weatherInfo.windGusts ?? '-'} km/j). Rekomendasi: Hentikan sementara pengecoran terbuka & pekerjaan ketinggian, amankan material peka air, dan dokumentasikan jam henti cuaca.`;
    setNewLog((prev) => ({
      ...prev,
      notes: prev.notes?.trim() ? `${prev.notes.trim()}\n${noteText}` : noteText,
    }));
    showToast('Catatan Rain Delay resmi berhasil ditambahkan ke kolom Catatan.', 'success');
  };

  const handleOpenModal = () => {
    setIsModalOpen(true);
    fetchJatitujuhWeather();
  };

  // Quick action from header to snap photo immediately then open form
  const handleQuickCamera = () => {
    setIsCameraModalOpen(true);
  };

  // Callback when a photo is captured via ProgressCameraModal
  const handleCameraCapture = async (photoDataUrl: string, caption?: string) => {
    // Ensure form modal is open so the user can verify and complete the log details
    if (!isModalOpen) {
      setIsModalOpen(true);
      fetchJatitujuhWeather();
    }

    setIsUploadingPhoto(true);
    let finalUrl = photoDataUrl;
    try {
      const uploaded = await uploadDataUrlToSupabaseStorage(photoDataUrl, IMAGES_BUCKET, {
        folder: 'daily-logs',
        fileName: `${(caption || 'laporan-harian').slice(0, 32)}.jpg`,
      });
      if (uploaded) {
        finalUrl = uploaded.publicUrl;
        showToast('Foto laporan harian berhasil diunggah ke Supabase Storage.', 'success');
      } else {
        showToast('Bucket gambar Supabase belum siap — foto dilampirkan secara lokal sementara.', 'warning');
      }
    } finally {
      setIsUploadingPhoto(false);
    }

    setNewLog((prev) => {
      const updatedPhotos = [finalUrl, ...(prev.photos || [])];
      let updatedSummary = prev.activitySummary;
      if (!updatedSummary && caption) {
        updatedSummary = `Pekerjaan: ${caption}`;
      }
      return {
        ...prev,
        photos: updatedPhotos,
        activitySummary: updatedSummary,
      };
    });
  };

  // Remove attached photo from form
  const handleRemovePhoto = (indexToRemove: number) => {
    setNewLog((prev) => ({
      ...prev,
      photos: (prev.photos || []).filter((_, i) => i !== indexToRemove),
    }));
  };

  // Handle direct file upload from form
  const handleDirectFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setIsUploadingPhoto(true);
    try {
      const uploaded = await uploadFileToSupabaseStorage(file, IMAGES_BUCKET, {
        folder: 'daily-logs',
        fileName: file.name,
      });
      if (uploaded) {
        setNewLog((prev) => ({
          ...prev,
          photos: [uploaded.publicUrl, ...(prev.photos || [])],
        }));
        showToast('Foto laporan harian berhasil diunggah ke Supabase Storage.', 'success');
        setIsUploadingPhoto(false);
        return;
      }
    } catch (err) {
      console.warn('[DAILY LOG UPLOAD] Fallback ke data URL lokal:', err);
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setNewLog((prev) => ({
          ...prev,
          photos: [dataUrl, ...(prev.photos || [])],
        }));
        showToast('Bucket gambar Supabase belum siap — foto dilampirkan secara lokal sementara.', 'warning');
      }
      setIsUploadingPhoto(false);
    };
    reader.onerror = () => {
      setIsUploadingPhoto(false);
      showToast('Gagal membaca berkas gambar.', 'error');
    };
    reader.readAsDataURL(file);
  };

  // Add URL photo manually
  const handleAddUrlPhoto = () => {
    if (!photoUrlInput.trim()) return;
    setNewLog((prev) => ({
      ...prev,
      photos: [photoUrlInput.trim(), ...(prev.photos || [])],
    }));
    setPhotoUrlInput('');
    setShowUrlInput(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLog.activitySummary) return;

    const logToSubmit = { ...newLog };
    if (photoUrlInput.trim() && !logToSubmit.photos.includes(photoUrlInput.trim())) {
      logToSubmit.photos = [photoUrlInput.trim(), ...(logToSubmit.photos || [])];
    }

    if (editingLog && onUpdateDailyLog) {
      onUpdateDailyLog({
        ...editingLog,
        ...logToSubmit,
        id: editingLog.id,
      });
      showToast('Laporan harian berhasil diperbarui.', 'success');
    } else {
      onAddDailyLog(logToSubmit);
      showToast('Laporan harian baru berhasil disimpan.', 'success');
    }

    setIsModalOpen(false);
    resetLogForm();
  };

  const getWeatherIcon = (weather: WeatherCondition) => {
    switch (weather) {
      case 'Cerah':
        return <Sun className="w-4 h-4 text-amber-500" />;
      case 'Berawan':
        return <Cloud className="w-4 h-4 text-slate-400" />;
      case 'Hujan Gerimis':
      case 'Hujan Lebat':
        return <CloudRain className="w-4 h-4 text-blue-500" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500">
              <ClipboardList className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">Monitoring Harian Pekerjaan</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pencatatan kondisi cuaca, tenaga kerja, volume pekerjaan, dan kegiatan harian di proyek FORESYNDO 2
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={() => {
              generateDailyLogsPDF(project || INITIAL_PROJECT_INFO, dailyLogs);
              showToast('Laporan Monitoring Harian PDF bertanda tangan QR berhasil diunduh.', 'success');
            }}
            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all shrink-0 cursor-pointer"
            title="Unduh rekap laporan monitoring harian berformat PDF lengkap dengan barcode QR"
          >
            <Download className="w-4 h-4" /> Unduh PDF
          </button>

          {canInput && (
            <>
              <button
                onClick={handleQuickCamera}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 border border-slate-700 shadow-md transition-all shrink-0 cursor-pointer"
                title="Buka kamera langsung untuk foto progress fisik dan buat laporan harian"
              >
                <Camera className="w-4 h-4 text-orange-400" /> Foto Progres (Kamera)
              </button>

              <button
                onClick={() => {
                  resetLogForm();
                  handleOpenModal();
                }}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg shadow-orange-500/20 transition-all shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Input Laporan Harian
              </button>

              {onQuickAddHSE && (
                <button
                  type="button"
                  onClick={() => setIsQuickK3Open(true)}
                  className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-700 dark:text-amber-300 hover:text-slate-950 border border-amber-500/30 text-xs font-bold flex items-center justify-center gap-1.5 transition-all shrink-0 cursor-pointer"
                  title="Catat cepat inspeksi APD, toolbox meeting, atau near-miss ke modul K3 / SMKK"
                >
                  <HardHat className="w-4 h-4" />
                  <span>Log K3 Harian{todayK3Count > 0 ? ` (${todayK3Count})` : ''}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Daily Logs List */}
      <div className="space-y-4">
        {dailyLogs.map((log) => (
          <div
            key={log.id}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-xl bg-slate-900 text-white text-xs font-black flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-orange-400" /> {log.date}
                </span>
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {getWeatherIcon(log.weather)} {log.weather}
                </span>
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-semibold">
                  <Users className="w-3.5 h-3.5" /> {log.workerCount} Pekerja
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-400 font-medium">
                  Penginput: <strong className="text-slate-700 dark:text-slate-300 font-semibold">{log.createdBy}</strong> &bull; Mandor: {log.mandorName}
                </span>
                {canManageLog(log) && (onUpdateDailyLog || onDeleteDailyLog) && (
                  <div className="flex items-center gap-1 ml-1">
                    {onUpdateDailyLog && (
                      <button
                        type="button"
                        onClick={() => handleOpenEditLog(log)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/20 text-slate-500 hover:text-amber-500 transition-colors cursor-pointer"
                        title="Edit Laporan Harian"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {onDeleteDailyLog && (
                      <button
                        type="button"
                        onClick={() => void handleConfirmDeleteLog(log)}
                        className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/20 text-slate-500 hover:text-rose-500 transition-colors cursor-pointer"
                        title="Hapus Laporan Harian"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="md:col-span-2 space-y-2">
                <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-orange-500" /> Ringkasan Kegiatan Harian:
                </h4>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                  {log.activitySummary}
                </p>

                {log.notes && (
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                    *Catatan Tambahan: {log.notes}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-white mb-1">Volume Pengerjaan:</h4>
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold">
                    {log.volumeDone || 'Sesuai Rincian Kegiatan'}
                  </div>
                </div>

                {log.photos && log.photos.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                        <Camera className="w-3.5 h-3.5 text-orange-500" /> Dokumentasi Foto:
                      </h4>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-400">
                        {log.photos.length} Foto
                      </span>
                    </div>

                    <div className={`grid gap-2 ${log.photos.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      {log.photos.map((photoUrl, pIdx) => (
                        <div
                          key={pIdx}
                          onClick={() =>
                            setPreviewPhoto({
                              url: photoUrl,
                              title: `Dokumentasi Laporan Harian - ${log.date} (Foto #${pIdx + 1})`,
                              date: log.date,
                              author: log.createdBy,
                              notes: log.activitySummary,
                            })
                          }
                          className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-video bg-slate-950 cursor-pointer shadow-sm hover:shadow-md transition-all"
                        >
                          <SafeImage
                            src={photoUrl}
                            alt={`Dokumentasi ${log.date} #${pIdx + 1}`}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <ZoomIn className="w-5 h-5 drop-shadow-md" />
                          </div>
                          <div className="absolute top-1 right-1">
                            <span
                              className={`inline-flex items-center gap-0.5 text-[8px] font-bold px-1.5 py-0.5 rounded-full backdrop-blur-sm border ${
                                isSupabaseStorageUrl(photoUrl)
                                  ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40'
                                  : 'bg-amber-500/25 text-amber-200 border-amber-400/40'
                              }`}
                            >
                              {isSupabaseStorageUrl(photoUrl) ? <Cloud className="w-2.5 h-2.5" /> : <HardDrive className="w-2.5 h-2.5" />}
                              {isSupabaseStorageUrl(photoUrl) ? 'Storage' : 'Lokal'}
                            </span>
                          </div>
                          <div className="absolute bottom-1 right-1 bg-black/70 text-white font-mono text-[9px] px-1.5 py-0.5 rounded backdrop-blur-sm">
                            #{pIdx + 1}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Input / Edit Daily Log */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
              {editingLog ? 'Edit Laporan Harian Proyek' : 'Input Laporan Harian Proyek'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Tanggal</label>
                  <input
                    type="date"
                    value={newLog.date}
                    onChange={(e) => setNewLog({ ...newLog, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold flex items-center gap-1">
                      Kondisi Cuaca
                    </label>
                    <button
                      type="button"
                      onClick={fetchJatitujuhWeather}
                      disabled={isFetchingWeather}
                      className="text-[10px] text-orange-500 hover:text-orange-600 font-bold flex items-center gap-1 disabled:opacity-50"
                      title="Sinkronkan cuaca terkini Jatitujuh, Majalengka"
                    >
                      {isFetchingWeather ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      Cek Realtime
                    </button>
                  </div>
                  <select
                    value={newLog.weather}
                    onChange={(e) => setNewLog({ ...newLog, weather: e.target.value as WeatherCondition })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
                  >
                    <option value="Cerah">Cerah</option>
                    <option value="Berawan">Berawan</option>
                    <option value="Hujan Gerimis">Hujan Gerimis</option>
                    <option value="Hujan Lebat">Hujan Lebat</option>
                  </select>
                </div>
              </div>

              {/* Realtime Weather Info Card */}
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                  <span className="font-semibold">Lokasi Proyek:</span> Jatitujuh, Majalengka
                </div>
                {isFetchingWeather ? (
                  <span className="text-orange-500 font-medium flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" /> Mengambil cuaca...
                  </span>
                ) : weatherInfo?.temp !== undefined ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                      {weatherInfo.temp}°C • {weatherInfo.label || weatherInfo.condition}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Lembap {weatherInfo.humidity ?? '-'}% • Angin {weatherInfo.windSpeed ?? '-'} km/j • Hujan {weatherInfo.rainChance ?? '-'}%
                    </span>
                  </div>
                ) : weatherInfo?.error ? (
                  <span className="text-amber-500 text-[10px]">{weatherInfo.error}</span>
                ) : (
                  <span className="text-slate-400 text-[10px]">Cuaca otomatis real-time (Open-Meteo)</span>
                )}
              </div>

              {isRainRiskActive && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                    <CloudRain className="w-4 h-4 shrink-0" />
                    <span>
                      <strong>Deteksi Risiko Hujan:</strong> {weatherInfo?.label || weatherInfo?.condition} ({weatherInfo?.rainChance ?? 0}% • {weatherInfo?.precipitation ?? 0} mm/jam).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAppendRainDelayNote}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-[10px] cursor-pointer shrink-0 transition-colors"
                  >
                    + Catat Rain Delay Otomatis
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Jumlah Pekerja</label>
                  <input
                    type="number"
                    value={newLog.workerCount}
                    onChange={(e) => setNewLog({ ...newLog, workerCount: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Nama Mandor / Penanggung Jawab</label>
                  <input
                    type="text"
                    value={newLog.mandorName}
                    onChange={(e) => setNewLog({ ...newLog, mandorName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Rincian Kegiatan Utama</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Deskripsikan pekerjaan cor, pasang bata, pembesian..."
                  value={newLog.activitySummary}
                  onChange={(e) => setNewLog({ ...newLog, activitySummary: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Volume Pekerjaan Terpenuhi</label>
                <input
                  type="text"
                  placeholder="Contoh: 85 m³ cor, 120 m² bata ringan"
                  value={newLog.volumeDone}
                  onChange={(e) => setNewLog({ ...newLog, volumeDone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs"
                />
              </div>

              {/* Photo Documentation & Camera Integration */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-orange-500" />
                    Dokumentasi Foto Progres Fisik
                  </label>
                  <span className="text-[10px] text-slate-400 font-medium">
                    {newLog.photos?.length || 0} Foto Terlampir
                  </span>
                </div>

                {/* Action Buttons: Camera, File Upload, URL */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCameraModalOpen(true)}
                    className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-orange-500/20 transition-all cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" /> Ambil Foto via Kamera
                  </button>

                  <button
                    type="button"
                    disabled={isUploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-60 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    {isUploadingPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    )}
                    {isUploadingPhoto ? 'Mengunggah...' : 'Upload Berkas / Galeri'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowUrlInput(!showUrlInput)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" /> {showUrlInput ? 'Tutup URL' : 'Tambah Link URL'}
                  </button>
                </div>

                {/* Optional URL Input */}
                {showUrlInput && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="https://images.unsplash.com/photo-..."
                      value={photoUrlInput}
                      onChange={(e) => setPhotoUrlInput(e.target.value)}
                      className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={handleAddUrlPhoto}
                      disabled={!photoUrlInput.trim()}
                      className="px-3 py-1.5 rounded-xl bg-orange-500 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
                    >
                      Lampirkan
                    </button>
                  </div>
                )}

                {/* Attached Photos Preview Grid */}
                {newLog.photos && newLog.photos.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                    {newLog.photos.map((photoUrl, idx) => (
                      <div
                        key={idx}
                        className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-video bg-slate-950 shadow-sm"
                      >
                        <SafeImage
                          src={photoUrl}
                          alt={`Lampiran Foto #${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-1 left-1 bg-black/70 text-white font-mono text-[9px] px-1.5 py-0.5 rounded backdrop-blur-sm">
                          Foto #{idx + 1}
                        </div>

                        {/* Action Overlays */}
                        <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                url: photoUrl,
                                title: `Foto Lampiran #${idx + 1}`,
                                date: newLog.date,
                                author: newLog.createdBy,
                                notes: newLog.activitySummary,
                              })
                            }
                            className="p-1.5 rounded-lg bg-white/20 text-white hover:bg-white/30 backdrop-blur-sm cursor-pointer"
                            title="Pratinjau Foto"
                          >
                            <ZoomIn className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(idx)}
                            className="p-1.5 rounded-lg bg-red-600/80 text-white hover:bg-red-600 backdrop-blur-sm cursor-pointer"
                            title="Hapus Foto"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center text-slate-400 text-[11px] flex items-center justify-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                    <span>Belum ada foto progres. Tekan <strong>"Ambil Foto via Kamera"</strong> untuk memfoto kondisi fisik site saat ini.</span>
                  </div>
                )}
              </div>

              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleDirectFileUpload}
                className="hidden"
              />

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    resetLogForm();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-300 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-black flex items-center gap-1.5 shadow-lg shadow-orange-500/20 transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />{' '}
                  {editingLog ? 'Simpan Perubahan' : 'Simpan Laporan Harian'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Real-time Progress Camera Modal */}
      <ProgressCameraModal
        isOpen={isCameraModalOpen}
        onClose={() => setIsCameraModalOpen(false)}
        onCapture={handleCameraCapture}
        logDate={newLog.date}
        defaultCaption={newLog.activitySummary}
      />

      {/* Fullscreen Photo Lightbox Modal */}
      <PhotoPreviewModal
        isOpen={!!previewPhoto}
        onClose={() => setPreviewPhoto(null)}
        photoUrl={previewPhoto?.url || null}
        title={previewPhoto?.title}
        date={previewPhoto?.date}
        author={previewPhoto?.author}
        notes={previewPhoto?.notes}
      />

      {/* Quick K3 / APD Modal */}
      {isQuickK3Open && onQuickAddHSE && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardHat className="w-4 h-4 text-amber-500" />
                <h3 className="font-black text-sm text-slate-900 dark:text-white">Catat Cepat K3 / APD Hari Ini</h3>
              </div>
              <button type="button" onClick={() => setIsQuickK3Open(false)} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Jenis Aktivitas</label>
                  <select value={k3Type} onChange={(e) => setK3Type(e.target.value as HSEInspectionType)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="Inspeksi APD">Inspeksi APD</option>
                    <option value="Toolbox Meeting">Toolbox Meeting</option>
                    <option value="Inspeksi Area">Inspeksi Area</option>
                    <option value="Near Miss">Near Miss</option>
                    <option value="Insiden Kerja">Insiden Kerja</option>
                  </select>
                </div>
                {k3Type === 'Inspeksi APD' ? (
                  <div>
                    <label className="block font-semibold mb-1">Kepatuhan APD (%)</label>
                    <input type="number" min={0} max={100} value={k3Apd} onChange={(e) => setK3Apd(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold mb-1">Tingkat Risiko</label>
                    <select value={k3Severity} onChange={(e) => setK3Severity(e.target.value as HSESeverity)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <option value="Rendah">Rendah</option>
                      <option value="Sedang">Sedang</option>
                      <option value="Tinggi">Tinggi</option>
                      <option value="Kritis">Kritis</option>
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="block font-semibold mb-1">Judul / Ringkasan K3</label>
                <input
                  type="text"
                  value={k3Title}
                  onChange={(e) => setK3Title(e.target.value)}
                  placeholder="Contoh: Pengecekan helm & rompi tim struktur pagi"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Lokasi Kerja</label>
                <input type="text" value={k3Location} onChange={(e) => setK3Location(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Catatan Singkat</label>
                <textarea rows={2} value={k3Desc} onChange={(e) => setK3Desc(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              {onOpenHSETab ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickK3Open(false);
                    onOpenHSETab();
                  }}
                  className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Buka Modul K3 →
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setIsQuickK3Open(false)} className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!k3Title.trim()) {
                      showToast('Ringkasan temuan K3 wajib diisi.', 'warning');
                      return;
                    }
                    onQuickAddHSE({
                      date: todayStr,
                      type: k3Type,
                      title: k3Title.trim(),
                      location: k3Location.trim() || 'Area Kerja Utama',
                      description: k3Desc.trim() || `Dicatat cepat dari Monitoring Harian (${todayStr}).`,
                      apdCompliancePercent: k3Type === 'Inspeksi APD' ? Math.min(100, Math.max(0, Number(k3Apd) || 0)) : undefined,
                      severity: k3Severity,
                      status: k3Type === 'Insiden Kerja' || k3Type === 'Near Miss' ? 'Terbuka' : 'Selesai',
                      inspector: defaultCreator,
                      updatedAt: new Date().toISOString(),
                    });
                    setK3Title('');
                    setK3Desc('');
                    setIsQuickK3Open(false);
                    showToast('Log K3 harian berhasil dicatat & disinkronkan.', 'success');
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Simpan Log K3
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
