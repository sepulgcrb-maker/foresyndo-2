import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  CloudSun,
  CloudRain,
  CloudLightning,
  CloudDrizzle,
  Cloud,
  CloudFog,
  Sun,
  Moon,
  Wind,
  Droplets,
  Gauge,
  Compass,
  Sunrise,
  Sunset,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  MapPin,
  HardHat,
  Truck,
  Building,
  Clock,
  LocateFixed,
  CloudOff,
} from 'lucide-react';
import {
  RealtimeWeatherData,
  SafetyLevel,
  WEATHER_LOCATION_PRESETS,
  WEATHER_REFRESH_INTERVAL_MS,
  WeatherIconKind,
  WeatherLocation,
  fetchRealtimeWeather,
  getSavedWeatherLocation,
  readCachedWeather,
  saveWeatherLocation,
} from '../../utils/weatherService';

export const WeatherIconGlyph: React.FC<{ kind: WeatherIconKind; className?: string }> = ({
  kind,
  className = 'w-6 h-6',
}) => {
  switch (kind) {
    case 'sun':
      return <Sun className={`${className} text-amber-400`} />;
    case 'moon':
      return <Moon className={`${className} text-indigo-300`} />;
    case 'partly-cloudy':
      return <CloudSun className={`${className} text-amber-300`} />;
    case 'cloudy':
      return <Cloud className={`${className} text-slate-300`} />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-sky-400`} />;
    case 'rain':
      return <CloudRain className={`${className} text-blue-400`} />;
    case 'heavy-rain':
      return <CloudRain className={`${className} text-indigo-400`} />;
    case 'thunder':
      return <CloudLightning className={`${className} text-yellow-400`} />;
    default:
      return <CloudSun className={`${className} text-sky-400`} />;
  }
};

function safetyBadgeStyle(status: SafetyLevel): { label: string; cls: string; dot: string } {
  if (status === 'danger') {
    return {
      label: 'Tunda / Siaga',
      cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
      dot: 'bg-rose-400',
    };
  }
  if (status === 'caution') {
    return {
      label: 'Waspada',
      cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
      dot: 'bg-amber-400',
    };
  }
  return {
    label: 'Aman',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    dot: 'bg-emerald-400',
  };
}

export const WeatherWidget: React.FC = () => {
  const [location, setLocation] = useState<WeatherLocation>(() => getSavedWeatherLocation());
  const [data, setData] = useState<RealtimeWeatherData | null>(() =>
    readCachedWeather(getSavedWeatherLocation().id)
  );
  const [loading, setLoading] = useState<boolean>(!readCachedWeather(getSavedWeatherLocation().id));
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [forecastTab, setForecastTab] = useState<'hourly' | 'daily'>('hourly');
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const loadWeather = useCallback(async (loc: WeatherLocation, force = false) => {
    try {
      if (force) setIsRefreshing(true);
      else setLoading((prev) => prev);
      setError(null);
      const next = await fetchRealtimeWeather(loc, { force });
      setData(next);
    } catch {
      setError('Gagal mengambil data cuaca real-time. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWeather(location, false);
    const interval = window.setInterval(() => {
      loadWeather(location, true);
    }, WEATHER_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [location, loadWeather]);

  // Listen if Header changes the saved location
  useEffect(() => {
    const onLocationChanged = (ev: Event) => {
      const nextLoc = (ev as CustomEvent<WeatherLocation>).detail;
      if (nextLoc && nextLoc.id !== location.id) {
        setLocation(nextLoc);
      }
    };
    window.addEventListener('foresyndo-weather-location-changed', onLocationChanged);
    return () => window.removeEventListener('foresyndo-weather-location-changed', onLocationChanged);
  }, [location.id]);

  // Close location popover on outside click
  useEffect(() => {
    if (!showLocationPicker) return;
    const handleClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowLocationPicker(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showLocationPicker]);

  const handleSelectLocation = (loc: WeatherLocation) => {
    setLocation(loc);
    saveWeatherLocation(loc);
    setShowLocationPicker(false);
    loadWeather(loc, true);
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      setError('Perangkat ini tidak mendukung deteksi lokasi GPS.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const gpsLoc: WeatherLocation = {
          id: 'gps',
          label: 'Lokasi GPS Saat Ini',
          region: `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        };
        setIsLocating(false);
        handleSelectLocation(gpsLoc);
      },
      () => {
        setIsLocating(false);
        setError('Izin lokasi ditolak atau tidak tersedia. Pilih lokasi proyek dari daftar.');
      },
      { timeout: 8000 }
    );
  };

  const globalMinTemp = data ? Math.min(...data.daily.map((d) => d.tempMin)) : 20;
  const globalMaxTemp = data ? Math.max(...data.daily.map((d) => d.tempMax)) : 35;
  const tempSpan = Math.max(1, globalMaxTemp - globalMinTemp);

  return (
    <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 text-white shadow-2xl space-y-5 relative overflow-hidden">
      {/* Subtle atmospheric glow */}
      <div className="absolute -top-28 -right-28 w-72 h-72 bg-gradient-to-br from-sky-500/15 to-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4 relative z-20">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/25 shrink-0">
            <WeatherIconGlyph kind={data?.icon || 'partly-cloudy'} className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-black text-white">
                Cuaca Real-Time Lapangan
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  data?.isCached
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    data?.isCached ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                {data?.isCached ? 'CACHE OFFLINE' : 'LIVE • AUTO 5 MNT'}
              </span>
            </div>

            <div className="relative mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400" ref={pickerRef}>
              <button
                type="button"
                onClick={() => setShowLocationPicker((v) => !v)}
                className="inline-flex items-center gap-1 text-slate-200 hover:text-sky-300 font-semibold transition-colors cursor-pointer"
                title="Ubah lokasi pantauan cuaca"
              >
                <MapPin className="w-3.5 h-3.5 text-orange-400" />
                <span>{location.label}</span>
                {location.region && (
                  <span className="text-slate-500 font-normal hidden sm:inline">• {location.region}</span>
                )}
              </button>

              {showLocationPicker && (
                <div className="absolute left-0 top-7 w-72 rounded-2xl bg-slate-950 border border-slate-700 shadow-2xl p-2 z-50 space-y-1">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Pilih Lokasi Pantauan
                  </div>
                  {WEATHER_LOCATION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectLocation(preset)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                        location.id === preset.id
                          ? 'bg-sky-500/20 text-sky-300 font-bold'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span>{preset.label}</span>
                      <span className="text-[10px] text-slate-500">{preset.region}</span>
                    </button>
                  ))}
                  <div className="pt-1 mt-1 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={handleUseGPS}
                      disabled={isLocating}
                      className="w-full px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <LocateFixed className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                      {isLocating ? 'Mendeteksi GPS...' : 'Gunakan Lokasi GPS Saya'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start md:self-center">
          {data && (
            <span className="text-[11px] font-medium text-slate-400 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              Update: <strong className="text-slate-200">{data.lastUpdatedWIB}</strong>
            </span>
          )}
          <button
            type="button"
            onClick={() => loadWeather(location, true)}
            disabled={isRefreshing}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
            title="Perbarui data cuaca sekarang"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-sky-400' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Loading / Error States */}
      {loading && !data ? (
        <div className="py-12 flex flex-col items-center justify-center space-y-3 text-slate-400">
          <RefreshCw className="w-7 h-7 animate-spin text-sky-400" />
          <p className="text-xs font-medium">Memuat telemetri cuaca real-time {location.label}...</p>
        </div>
      ) : error && !data ? (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs flex items-center gap-3">
          <CloudOff className="w-5 h-5 shrink-0" />
          <div>
            <p className="font-bold">{error}</p>
            <button
              type="button"
              onClick={() => loadWeather(location, true)}
              className="mt-1 underline text-[11px] font-semibold cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      ) : data ? (
        <div className="space-y-5 relative z-10">
          {error && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[11px] flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{error} Menampilkan data terakhir yang tersimpan.</span>
            </div>
          )}

          {/* Top Grid: Live Telemetry + Construction Impact */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Hero Current Weather */}
            <div className="lg:col-span-5 p-5 rounded-2xl bg-gradient-to-br from-slate-800/90 to-slate-900 border border-slate-700/80 flex flex-col justify-between space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                    Kondisi Saat Ini
                  </span>
                  <div className="flex items-baseline gap-2.5 mt-1">
                    <span className="text-4xl sm:text-5xl font-black text-white tabular-nums">
                      {Math.round(data.temperature)}°C
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      Terasa {Math.round(data.apparentTemperature)}°C
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-200 mt-1">{data.conditionLabel}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-700/60">
                  <WeatherIconGlyph kind={data.icon} className="w-10 h-10" />
                </div>
              </div>

              {/* Detailed Atmospheric Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-3 border-t border-slate-700/60 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-800">
                  <span className="text-slate-400 text-[10px] flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-sky-400" /> Kelembapan
                  </span>
                  <span className="font-black text-slate-100 mt-0.5 block tabular-nums">
                    {data.humidity}%
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-800">
                  <span className="text-slate-400 text-[10px] flex items-center gap-1">
                    <Wind className="w-3 h-3 text-emerald-400" /> Angin / Gust
                  </span>
                  <span className="font-black text-slate-100 mt-0.5 block tabular-nums">
                    {Math.round(data.windSpeed)} / {Math.round(data.windGusts)} km/j
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-800">
                  <span className="text-slate-400 text-[10px] flex items-center gap-1">
                    <CloudRain className="w-3 h-3 text-blue-400" /> Peluang Hujan
                  </span>
                  <span className="font-black text-amber-300 mt-0.5 block tabular-nums">
                    {data.rainChanceNow}% ({data.precipitation.toFixed(1)} mm)
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-800">
                  <span className="text-slate-400 text-[10px] flex items-center gap-1">
                    <Compass className="w-3 h-3 text-indigo-400" /> Arah Angin
                  </span>
                  <span className="font-bold text-slate-100 mt-0.5 block truncate">
                    {data.windDirectionText}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-800">
                  <span className="text-slate-400 text-[10px] flex items-center gap-1">
                    <Gauge className="w-3 h-3 text-cyan-400" /> Tekanan / UV
                  </span>
                  <span className="font-bold text-slate-100 mt-0.5 block tabular-nums">
                    {data.pressure} hPa • UV {data.uvIndexNow.toFixed(0)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-800">
                  <span className="text-slate-400 text-[10px] flex items-center gap-1">
                    <Sunrise className="w-3 h-3 text-amber-400" /> Terbit / Benam
                  </span>
                  <span className="font-bold text-slate-100 mt-0.5 block text-[10px] tabular-nums">
                    {data.sunrise.replace(' WIB', '')} / {data.sunset.replace(' WIB', '')}
                  </span>
                </div>
              </div>
            </div>

            {/* Real-Time Field Operational Impact */}
            <div className="lg:col-span-7 p-5 rounded-2xl bg-slate-800/70 border border-slate-700/80 flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between border-b border-slate-700/60 pb-2.5">
                <h4 className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4" />
                  Dampak Operasional Lapangan Real-Time
                </h4>
                <span className="text-[10px] text-slate-400 font-medium">
                  Awan: {data.cloudCover}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  {
                    icon: Building,
                    iconColor: 'text-orange-400',
                    title: 'Pengecoran Beton',
                    item: data.impactAnalysis.concretePouring,
                  },
                  {
                    icon: Truck,
                    iconColor: 'text-amber-400',
                    title: 'Alat Berat & Crane',
                    item: data.impactAnalysis.heavyEquipment,
                  },
                  {
                    icon: HardHat,
                    iconColor: 'text-emerald-400',
                    title: 'Pekerjaan Luar & Tinggi',
                    item: data.impactAnalysis.outdoorWork,
                  },
                  {
                    icon: CheckCircle2,
                    iconColor: 'text-sky-400',
                    title: 'Keselamatan K3',
                    item: data.impactAnalysis.k3Safety,
                  },
                ].map(({ icon: Icon, iconColor, title, item }) => {
                  const badge = safetyBadgeStyle(item.status);
                  return (
                    <div
                      key={title}
                      className="p-3 rounded-xl bg-slate-950/45 border border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-100 flex items-center gap-1.5">
                          <Icon className={`w-3.5 h-3.5 ${iconColor}`} />
                          {title}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${badge.cls}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-slate-300 text-[11px] leading-relaxed">{item.summary}</p>
                    </div>
                  );
                })}
              </div>

              {/* Action Recommendations */}
              <div className="pt-2 border-t border-slate-700/60">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 mb-1.5">
                  Rekomendasi Tindakan Lapangan
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {data.recommendations.slice(0, 3).map((rec, idx) => (
                    <div
                      key={idx}
                      className="text-[11px] text-slate-300 flex items-start gap-2 leading-snug"
                    >
                      <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-300 font-black text-[9px] flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{rec}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Forecast Tabs: Hourly 12h vs Daily 7d */}
          <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h5 className="text-xs font-extrabold text-slate-200 uppercase tracking-wider">
                  {forecastTab === 'hourly' ? 'Prakiraan 12 Jam Ke Depan' : 'Prakiraan 7 Hari Ke Depan'}
                </h5>
                <span className="hidden sm:inline text-[10px] text-slate-400">
                  • Membantu penjadwalan ready-mix &amp; mobilisasi
                </span>
              </div>

              <div className="inline-flex rounded-xl bg-slate-950/60 p-1 border border-slate-700/60 self-start">
                <button
                  type="button"
                  onClick={() => setForecastTab('hourly')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    forecastTab === 'hourly'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Per Jam (12 Jam)
                </button>
                <button
                  type="button"
                  onClick={() => setForecastTab('daily')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    forecastTab === 'daily'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Harian (7 Hari)
                </button>
              </div>
            </div>

            {forecastTab === 'hourly' ? (
              <div className="flex gap-2.5 overflow-x-auto pb-1.5 scrollbar-thin">
                {data.hourly.map((h, idx) => (
                  <div
                    key={h.timeIso}
                    className={`min-w-[82px] shrink-0 p-2.5 rounded-xl border text-center space-y-1.5 transition-colors ${
                      idx === 0
                        ? 'bg-sky-500/15 border-sky-500/40'
                        : 'bg-slate-950/45 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <p className={`text-[10px] font-bold ${idx === 0 ? 'text-sky-300' : 'text-slate-400'}`}>
                      {h.hourLabel}
                    </p>
                    <div className="flex justify-center">
                      <WeatherIconGlyph kind={h.icon} className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-black text-white tabular-nums">{h.temperature}°</p>
                    <div className="flex items-center justify-center gap-0.5 text-[10px] text-blue-300 font-semibold tabular-nums">
                      <Droplets className="w-2.5 h-2.5" />
                      {h.rainChance}%
                    </div>
                    <p className="text-[9px] text-slate-500 tabular-nums">{h.windSpeed} km/j</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/40 overflow-hidden">
                {data.daily.map((d, idx) => {
                  const leftPct = ((d.tempMin - globalMinTemp) / tempSpan) * 100;
                  const widthPct = Math.max(12, ((d.tempMax - d.tempMin) / tempSpan) * 100);
                  return (
                    <div
                      key={d.dateIso}
                      className="px-3.5 py-2.5 grid grid-cols-12 items-center gap-2 text-xs hover:bg-slate-900/60"
                    >
                      <div className="col-span-4 sm:col-span-3 flex items-center gap-2">
                        <span className={`font-bold ${idx === 0 ? 'text-sky-300' : 'text-slate-100'}`}>
                          {d.dayLabel}
                        </span>
                        <span className="text-[10px] text-slate-500 hidden sm:inline">{d.dateShort}</span>
                      </div>
                      <div className="col-span-3 sm:col-span-3 flex items-center gap-2">
                        <WeatherIconGlyph kind={d.icon} className="w-4 h-4 shrink-0" />
                        <span className="text-[11px] text-slate-300 truncate hidden sm:inline">
                          {d.conditionLabel}
                        </span>
                        <span className="text-[10px] text-blue-300 font-semibold tabular-nums sm:ml-auto">
                          {d.rainChance}%
                        </span>
                      </div>
                      <div className="col-span-5 sm:col-span-4 flex items-center gap-2">
                        <span className="text-[11px] text-slate-400 w-7 text-right tabular-nums">
                          {d.tempMin}°
                        </span>
                        <div className="flex-1 h-1.5 rounded-full bg-slate-800 relative overflow-hidden">
                          <div
                            className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-orange-500"
                            style={{ left: `${leftPct}%`, width: `${Math.min(100 - leftPct, widthPct)}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-white w-7 tabular-nums">
                          {d.tempMax}°
                        </span>
                      </div>
                      <div className="hidden sm:flex sm:col-span-2 items-center justify-end gap-1.5 text-[10px] text-slate-400 tabular-nums">
                        <Sunset className="w-3 h-3 text-orange-400/70" />
                        <span>{d.precipitationSum.toFixed(1)} mm</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Source attribution */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 pt-1">
            <span>
              Koordinat: {data.lat.toFixed(4)}, {data.lon.toFixed(4)} • Zona waktu Asia/Jakarta (WIB)
            </span>
            <a
              href={data.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-slate-400 hover:text-sky-300 transition-colors"
            >
              <span>Data meteorologi real-time: {data.sourceName}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
};
