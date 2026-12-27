import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Droplets,
  Wind,
  CloudRain,
  RefreshCw,
  MapPin,
  Clock,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  RealtimeWeatherData,
  WEATHER_REFRESH_INTERVAL_MS,
  WeatherLocation,
  fetchRealtimeWeather,
  getSavedWeatherLocation,
  readCachedWeather,
} from '../../utils/weatherService';
import { WeatherIconGlyph } from '../dashboard/WeatherWidget';

interface HeaderWeatherBadgeProps {
  darkMode: boolean;
}

export const HeaderWeatherBadge: React.FC<HeaderWeatherBadgeProps> = ({ darkMode }) => {
  const [location, setLocation] = useState<WeatherLocation>(() => getSavedWeatherLocation());
  const [data, setData] = useState<RealtimeWeatherData | null>(() =>
    readCachedWeather(getSavedWeatherLocation().id)
  );
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadWeather = useCallback(async (loc: WeatherLocation, force = false) => {
    try {
      if (force) setRefreshing(true);
      const next = await fetchRealtimeWeather(loc, { force });
      setData(next);
    } catch {
      // fail silently on compact header badge
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWeather(location, false);
    const interval = window.setInterval(() => {
      loadWeather(location, true);
    }, WEATHER_REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [location, loadWeather]);

  useEffect(() => {
    const onLocChanged = (ev: Event) => {
      const nextLoc = (ev as CustomEvent<WeatherLocation>).detail;
      if (nextLoc) {
        setLocation(nextLoc);
        loadWeather(nextLoc, false);
      }
    };
    window.addEventListener('foresyndo-weather-location-changed', onLocChanged);
    return () => window.removeEventListener('foresyndo-weather-location-changed', onLocChanged);
  }, [loadWeather]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  if (!data) return null;

  const pourStatus = data.impactAnalysis.concretePouring.status;

  return (
    <div className="relative hidden md:block" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
          darkMode
            ? 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-100'
            : 'bg-white/90 hover:bg-sky-50 border-sky-200/90 text-slate-800 shadow-xs'
        }`}
        title={`Cuaca Real-Time ${data.location}: ${data.conditionLabel}, ${Math.round(data.temperature)}°C`}
      >
        <WeatherIconGlyph kind={data.icon} className="w-4 h-4 shrink-0" />
        <span className="tabular-nums font-black">{Math.round(data.temperature)}°C</span>
        <span className={`w-1.5 h-1.5 rounded-full ${
          pourStatus === 'danger'
            ? 'bg-rose-500'
            : pourStatus === 'caution'
            ? 'bg-amber-400'
            : 'bg-emerald-500'
        }`} />
      </button>

      {open && (
        <div
          className={`absolute right-0 mt-2 w-80 rounded-2xl border shadow-2xl p-4 z-50 space-y-3 ${
            darkMode
              ? 'bg-slate-900 border-slate-700 text-white'
              : 'bg-white border-sky-200 text-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-500">
                <MapPin className="w-3 h-3" />
                <span className="truncate max-w-[170px]">{data.location}</span>
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-black tabular-nums">{Math.round(data.temperature)}°C</span>
                <span className={`text-xs font-semibold ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                  {data.conditionLabel}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <WeatherIconGlyph kind={data.icon} className="w-8 h-8" />
              <button
                type="button"
                onClick={() => loadWeather(location, true)}
                disabled={refreshing}
                className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                  darkMode
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                }`}
                title="Perbarui cuaca sekarang"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-sky-500' : ''}`} />
              </button>
            </div>
          </div>

          <div className={`grid grid-cols-3 gap-2 text-[11px] py-2 border-y ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
            <div className="flex flex-col items-center">
              <Droplets className="w-3.5 h-3.5 text-sky-500 mb-0.5" />
              <span className="font-bold tabular-nums">{data.humidity}%</span>
              <span className="text-[9px] text-slate-400">Lembap</span>
            </div>
            <div className="flex flex-col items-center">
              <Wind className="w-3.5 h-3.5 text-emerald-500 mb-0.5" />
              <span className="font-bold tabular-nums">{Math.round(data.windSpeed)} km/j</span>
              <span className="text-[9px] text-slate-400">Angin</span>
            </div>
            <div className="flex flex-col items-center">
              <CloudRain className="w-3.5 h-3.5 text-blue-500 mb-0.5" />
              <span className="font-bold tabular-nums">{data.rainChanceNow}%</span>
              <span className="text-[9px] text-slate-400">Hujan</span>
            </div>
          </div>

          {/* Concrete pouring status */}
          <div
            className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
              pourStatus === 'danger'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-300'
                : pourStatus === 'caution'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {pourStatus === 'safe' ? (
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>
              <strong>Pengecoran:</strong> {data.impactAnalysis.concretePouring.summary}
            </span>
          </div>

          {/* Next 5 hours */}
          <div className="grid grid-cols-5 gap-1.5">
            {data.hourly.slice(0, 5).map((h, i) => (
              <div
                key={h.timeIso}
                className={`p-1.5 rounded-xl text-center text-[10px] border ${
                  darkMode ? 'bg-slate-800/70 border-slate-700/70' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <span className="block text-[9px] text-slate-400 font-semibold">
                  {i === 0 ? 'Kini' : h.hourLabel}
                </span>
                <div className="flex justify-center my-0.5">
                  <WeatherIconGlyph kind={h.icon} className="w-3.5 h-3.5" />
                </div>
                <span className="font-bold tabular-nums">{h.temperature}°</span>
                <span className="block text-[9px] text-blue-500 tabular-nums">{h.rainChance}%</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> Update: {data.lastUpdatedWIB}
            </span>
            <span>Auto 5 mnt</span>
          </div>
        </div>
      )}
    </div>
  );
};
