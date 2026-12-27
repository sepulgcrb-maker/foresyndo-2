import { WeatherCondition } from '../types';

export interface WeatherLocation {
  id: string;
  label: string;
  region: string;
  lat: number;
  lon: number;
}

export const WEATHER_LOCATION_PRESETS: WeatherLocation[] = [
  { id: 'jatitujuh', label: 'Jatitujuh, Majalengka', region: 'Lokasi Proyek Utama', lat: -6.6575, lon: 108.2256 },
  { id: 'majalengka', label: 'Majalengka Kota', region: 'Jawa Barat', lat: -6.8369, lon: 108.2279 },
  { id: 'cirebon', label: 'Cirebon', region: 'Jawa Barat', lat: -6.732, lon: 108.5523 },
  { id: 'indramayu', label: 'Indramayu', region: 'Jawa Barat', lat: -6.3276, lon: 108.3249 },
  { id: 'bandung', label: 'Bandung', region: 'Jawa Barat', lat: -6.9175, lon: 107.6191 },
  { id: 'jakarta', label: 'Jakarta Pusat', region: 'DKI Jakarta', lat: -6.1751, lon: 106.865 },
];

export type WeatherIconKind =
  | 'sun'
  | 'moon'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'thunder';

export type SafetyLevel = 'safe' | 'caution' | 'danger';

export interface HourlyForecastItem {
  timeIso: string;
  hourLabel: string;
  temperature: number;
  rainChance: number;
  precipitation: number;
  windSpeed: number;
  uvIndex: number;
  weatherCode: number;
  conditionLabel: string;
  icon: WeatherIconKind;
}

export interface DailyForecastItem {
  dateIso: string;
  dayLabel: string;
  dateShort: string;
  weatherCode: number;
  conditionLabel: string;
  icon: WeatherIconKind;
  tempMin: number;
  tempMax: number;
  rainChance: number;
  precipitationSum: number;
  windMax: number;
  uvMax: number;
  sunrise?: string;
  sunset?: string;
}

export interface FieldImpactItem {
  status: SafetyLevel;
  summary: string;
}

export interface RealtimeWeatherData {
  location: string;
  region?: string;
  lat: number;
  lon: number;
  timezone: string;
  temperature: number;
  apparentTemperature: number;
  weatherCode: number;
  conditionLabel: string;
  appCondition: WeatherCondition;
  icon: WeatherIconKind;
  isDay: boolean;
  humidity: number;
  windSpeed: number;
  windGusts: number;
  windDirectionDeg: number;
  windDirectionText: string;
  precipitation: number;
  rainChanceNow: number;
  cloudCover: number;
  pressure: number;
  uvIndexNow: number;
  sunrise: string;
  sunset: string;
  impactAnalysis: {
    concretePouring: FieldImpactItem;
    heavyEquipment: FieldImpactItem;
    outdoorWork: FieldImpactItem;
    k3Safety: FieldImpactItem;
  };
  recommendations: string[];
  hourly: HourlyForecastItem[];
  daily: DailyForecastItem[];
  fetchedAtIso: string;
  lastUpdatedWIB: string;
  sourceName: string;
  sourceUrl: string;
  isCached?: boolean;
}

const STORAGE_CACHE_KEY = 'FORESYNDO_REALTIME_WEATHER_V2';
export const WEATHER_REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 menit

export function mapWmoCode(
  code: number,
  isDay = true
): { label: string; appCondition: WeatherCondition; icon: WeatherIconKind } {
  if (code === 0) {
    return { label: isDay ? 'Cerah' : 'Cerah Malam', appCondition: 'Cerah', icon: isDay ? 'sun' : 'moon' };
  }
  if (code === 1) {
    return { label: isDay ? 'Cerah Berawan' : 'Berawan Tipis', appCondition: 'Cerah', icon: isDay ? 'partly-cloudy' : 'moon' };
  }
  if (code === 2) {
    return { label: 'Sebagian Berawan', appCondition: 'Berawan', icon: 'partly-cloudy' };
  }
  if (code === 3) {
    return { label: 'Berawan Tebal', appCondition: 'Berawan', icon: 'cloudy' };
  }
  if (code === 45 || code === 48) {
    return { label: 'Berkabut', appCondition: 'Berawan', icon: 'fog' };
  }
  if ([51, 53, 55, 56, 57].includes(code)) {
    return { label: 'Gerimis', appCondition: 'Hujan Gerimis', icon: 'drizzle' };
  }
  if ([61, 63, 80].includes(code)) {
    return { label: code === 61 ? 'Hujan Ringan' : 'Hujan Sedang', appCondition: 'Hujan Gerimis', icon: 'rain' };
  }
  if ([65, 66, 67, 81, 82].includes(code)) {
    return { label: 'Hujan Lebat', appCondition: 'Hujan Lebat', icon: 'heavy-rain' };
  }
  if ([95, 96, 99].includes(code)) {
    return { label: 'Hujan Petir', appCondition: 'Hujan Lebat', icon: 'thunder' };
  }
  return { label: 'Berawan', appCondition: 'Berawan', icon: 'cloudy' };
}

export function windDegreesToCompass(deg: number): string {
  const dirs = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return dirs[idx];
}

function formatWibTime(isoString?: string): string {
  if (!isoString) return '-';
  const match = isoString.match(/T(\d{2}:\d{2})/);
  if (match) return `${match[1]} WIB`;
  return isoString;
}

function computeFieldGuidance(
  temp: number,
  humidity: number,
  windSpeed: number,
  windGusts: number,
  precipitation: number,
  rainChanceNow: number,
  next6hRainMax: number,
  uvIndexNow: number,
  weatherCode: number
): {
  impactAnalysis: RealtimeWeatherData['impactAnalysis'];
  recommendations: string[];
} {
  const isThunder = [95, 96, 99].includes(weatherCode);
  const isHeavyRain = [65, 66, 67, 81, 82].includes(weatherCode) || precipitation >= 4;
  const isRaining = isHeavyRain || isThunder || precipitation > 0.2 || [51, 53, 55, 61, 63, 80].includes(weatherCode);
  const isHighWind = windGusts >= 35 || windSpeed >= 25;
  const isVeryHot = temp >= 34;

  // Concrete pouring
  let concretePouring: FieldImpactItem;
  if (isHeavyRain || isThunder || precipitation >= 2) {
    concretePouring = {
      status: 'danger',
      summary: `Tunda pengecoran terbuka. Hujan aktif (${precipitation.toFixed(1)} mm/jam) berisiko merusak rasio air-semen dan permukaan beton.`,
    };
  } else if (isRaining || rainChanceNow >= 60 || next6hRainMax >= 70) {
    concretePouring = {
      status: 'caution',
      summary: `Waspada hujan (peluang 6 jam kedepan hingga ${next6hRainMax}%). Siapkan terpal pelindung sebelum mulai pengecoran.`,
    };
  } else if (isVeryHot || (temp >= 32 && humidity < 60)) {
    concretePouring = {
      status: 'caution',
      summary: `Suhu cukup tinggi (${Math.round(temp)}°C). Prioritaskan curing beton intensif & hindari jeda cold-joint pada siang puncak.`,
    };
  } else {
    concretePouring = {
      status: 'safe',
      summary: `Kondisi ideal untuk pengecoran struktur dan plesteran. Lanjutkan sesuai jadwal dengan kontrol slump normal.`,
    };
  }

  // Heavy equipment
  let heavyEquipment: FieldImpactItem;
  if (isThunder || windGusts >= 45) {
    heavyEquipment = {
      status: 'danger',
      summary: `Hentikan sementara operasi crane & lifting. Hembusan angin (${Math.round(windGusts)} km/jam) atau petir membahayakan alat tinggi.`,
    };
  } else if (isHeavyRain || isHighWind || next6hRainMax >= 75) {
    heavyEquipment = {
      status: 'caution',
      summary: `Waspada tanah licin & daya dukung tanah menurun. Periksa jalur manuver excavator/dump truck dan rem alat berat.`,
    };
  } else {
    heavyEquipment = {
      status: 'safe',
      summary: `Operasi alat berat aman. Pastikan inspeksi harian (P2H) dan jalur akses logistik tetap steril.`,
    };
  }

  // Outdoor & height work
  let outdoorWork: FieldImpactItem;
  if (isThunder || isHeavyRain || windGusts >= 40) {
    outdoorWork = {
      status: 'danger',
      summary: `Hentikan pekerjaan di ketinggian (scaffolding/atap) dan pengelasan luar ruang hingga cuaca kembali normal.`,
    };
  } else if (isRaining || isHighWind) {
    outdoorWork = {
      status: 'caution',
      summary: `Kurangi aktivitas luar yang rawan terpeleset. Pastikan peralatan listrik & panel lapangan terlindung dari cipratan air.`,
    };
  } else {
    outdoorWork = {
      status: 'safe',
      summary: `Pekerjaan struktur luar, dinding, dan finishing fasad dapat berjalan optimal sesuai target harian.`,
    };
  }

  // K3 Safety
  let k3Safety: FieldImpactItem;
  if (isThunder) {
    k3Safety = {
      status: 'danger',
      summary: `Siaga petir aktif. Evakuasi pekerja dari area terbuka dan rangka baja ke shelter beratap yang aman.`,
    };
  } else if (uvIndexNow >= 8 || isVeryHot) {
    k3Safety = {
      status: 'caution',
      summary: `Indeks UV tinggi (${uvIndexNow.toFixed(1)}) / panas terik. Wajibkan air minum cukup dan rotasi istirahat teduh tiap 2 jam.`,
    };
  } else if (isRaining) {
    k3Safety = {
      status: 'caution',
      summary: `Lantai kerja berpotensi licin. Pastikan sepatu safety anti-selip, jas hujan kerja, dan pengamanan kabel listrik.`,
    };
  } else {
    k3Safety = {
      status: 'safe',
      summary: `Risiko cuaca terhadap K3 rendah. Tetap jalankan briefing toolbox meeting pagi dan pemakaian APD standar.`,
    };
  }

  const recommendations: string[] = [];
  if (isThunder || isHeavyRain) {
    recommendations.push('Amankan seluruh material peka air (semen, panel listrik, gipsum) menggunakan terpal tertutup rapat.');
    recommendations.push('Aktifkan pompa dewatering di galian pondasi/basement untuk mencegah genangan berkepanjangan.');
    recommendations.push('Catat jam henti cuaca (rain delay) pada Monitoring Harian sebagai dokumentasi resmi proyek.');
  } else if (next6hRainMax >= 60) {
    recommendations.push(`Peluang hujan dalam 6 jam ke depan mencapai ${next6hRainMax}%. Selesaikan pekerjaan luar kritis sebelum hujan turun.`);
    recommendations.push('Siapkan terpal darurat di sekitar area cor terbuka dan tumpukan semen.');
  } else if (isVeryHot || uvIndexNow >= 7) {
    recommendations.push('Jadwalkan pengecoran massal pada pagi (06.30–10.30 WIB) atau sore hari untuk menjaga kualitas hidrasi beton.');
    recommendations.push('Sediakan stasiun air minum elektrolit dan area teduh bagi pekerja lapangan untuk mencegah heat stress.');
  } else {
    recommendations.push('Manfaatkan kondisi cuaca mendukung untuk mengejar progres pekerjaan struktur dan pekerjaan luar ruang.');
    recommendations.push('Tetap pantau update prakiraan per jam sebelum memulai jadwal ready-mix atau pengangkatan crane.');
  }
  if (isHighWind) {
    recommendations.push(`Kecepatan hembusan angin mencapai ${Math.round(windGusts)} km/jam — periksa ikatan scaffolding, jaring pengaman, dan material ringan.`);
  } else {
    recommendations.push('Lakukan pengecekan rutin drainase sementara proyek agar air hujan langsung mengalir ke saluran luar.');
  }

  return {
    impactAnalysis: { concretePouring, heavyEquipment, outdoorWork, k3Safety },
    recommendations,
  };
}

export function buildRealtimeWeatherFromOpenMeteo(
  raw: any,
  location: WeatherLocation
): RealtimeWeatherData {
  const cur = raw?.current || {};
  const hourlyRaw = raw?.hourly || {};
  const dailyRaw = raw?.daily || {};

  const temp = Number(cur.temperature_2m ?? 0);
  const apparent = Number(cur.apparent_temperature ?? temp);
  const weatherCode = Number(cur.weather_code ?? 0);
  const isDay = Number(cur.is_day ?? 1) === 1;
  const humidity = Math.round(Number(cur.relative_humidity_2m ?? 0));
  const windSpeed = Number(cur.wind_speed_10m ?? 0);
  const windGusts = Number(cur.wind_gusts_10m ?? windSpeed);
  const windDirectionDeg = Number(cur.wind_direction_10m ?? 0);
  const precipitation = Number(cur.precipitation ?? cur.rain ?? 0);
  const cloudCover = Math.round(Number(cur.cloud_cover ?? 0));
  const pressure = Math.round(Number(cur.surface_pressure ?? 1013));

  const mapped = mapWmoCode(weatherCode, isDay);

  // Align hourly list starting from current hour
  const hourlyTimes: string[] = Array.isArray(hourlyRaw.time) ? hourlyRaw.time : [];
  const currentTimePrefix = String(cur.time || '').slice(0, 13);
  let startIdx = hourlyTimes.findIndex((t) => t.slice(0, 13) === currentTimePrefix);
  if (startIdx < 0) startIdx = 0;

  const hourly: HourlyForecastItem[] = hourlyTimes.slice(startIdx, startIdx + 12).map((t, offset) => {
    const i = startIdx + offset;
    const hCode = Number(hourlyRaw.weather_code?.[i] ?? weatherCode);
    const hHour = Number(String(t).slice(11, 13));
    const hIsDay = hHour >= 6 && hHour < 18;
    const hMap = mapWmoCode(hCode, hIsDay);
    return {
      timeIso: t,
      hourLabel: offset === 0 ? 'Sekarang' : `${String(t).slice(11, 16)}`,
      temperature: Math.round(Number(hourlyRaw.temperature_2m?.[i] ?? temp)),
      rainChance: Math.round(Number(hourlyRaw.precipitation_probability?.[i] ?? 0)),
      precipitation: Number(hourlyRaw.precipitation?.[i] ?? 0),
      windSpeed: Math.round(Number(hourlyRaw.wind_speed_10m?.[i] ?? windSpeed)),
      uvIndex: Number(hourlyRaw.uv_index?.[i] ?? 0),
      weatherCode: hCode,
      conditionLabel: hMap.label,
      icon: hMap.icon,
    };
  });

  const rainChanceNow = hourly[0]?.rainChance ?? 0;
  const uvIndexNow = hourly[0]?.uvIndex ?? 0;
  const next6hRainMax = hourly.slice(0, 6).reduce((max, h) => Math.max(max, h.rainChance), 0);

  // Build 7-day forecast
  const dailyTimes: string[] = Array.isArray(dailyRaw.time) ? dailyRaw.time : [];
  const daily: DailyForecastItem[] = dailyTimes.slice(0, 7).map((dateStr, i) => {
    const dCode = Number(dailyRaw.weather_code?.[i] ?? 1);
    const dMap = mapWmoCode(dCode, true);
    const dt = new Date(`${dateStr}T00:00:00`);
    const dayLabel =
      i === 0
        ? 'Hari Ini'
        : i === 1
        ? 'Besok'
        : dt.toLocaleDateString('id-ID', { weekday: 'short' });
    const dateShort = dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

    return {
      dateIso: dateStr,
      dayLabel,
      dateShort,
      weatherCode: dCode,
      conditionLabel: dMap.label,
      icon: dMap.icon,
      tempMin: Math.round(Number(dailyRaw.temperature_2m_min?.[i] ?? temp - 3)),
      tempMax: Math.round(Number(dailyRaw.temperature_2m_max?.[i] ?? temp + 2)),
      rainChance: Math.round(Number(dailyRaw.precipitation_probability_max?.[i] ?? 0)),
      precipitationSum: Number(dailyRaw.precipitation_sum?.[i] ?? 0),
      windMax: Math.round(Number(dailyRaw.wind_speed_10m_max?.[i] ?? windSpeed)),
      uvMax: Number(dailyRaw.uv_index_max?.[i] ?? uvIndexNow),
      sunrise: formatWibTime(dailyRaw.sunrise?.[i]),
      sunset: formatWibTime(dailyRaw.sunset?.[i]),
    };
  });

  const { impactAnalysis, recommendations } = computeFieldGuidance(
    temp,
    humidity,
    windSpeed,
    windGusts,
    precipitation,
    rainChanceNow,
    next6hRainMax,
    uvIndexNow,
    weatherCode
  );

  const now = new Date();
  const lastUpdatedWIB =
    now.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB';

  return {
    location: location.label,
    region: location.region,
    lat: location.lat,
    lon: location.lon,
    timezone: 'Asia/Jakarta',
    temperature: Math.round(temp * 10) / 10,
    apparentTemperature: Math.round(apparent * 10) / 10,
    weatherCode,
    conditionLabel: mapped.label,
    appCondition: mapped.appCondition,
    icon: mapped.icon,
    isDay,
    humidity,
    windSpeed: Math.round(windSpeed * 10) / 10,
    windGusts: Math.round(windGusts * 10) / 10,
    windDirectionDeg,
    windDirectionText: windDegreesToCompass(windDirectionDeg),
    precipitation: Math.round(precipitation * 10) / 10,
    rainChanceNow,
    cloudCover,
    pressure,
    uvIndexNow: Math.round(uvIndexNow * 10) / 10,
    sunrise: daily[0]?.sunrise || '-',
    sunset: daily[0]?.sunset || '-',
    impactAnalysis,
    recommendations,
    hourly,
    daily,
    fetchedAtIso: now.toISOString(),
    lastUpdatedWIB,
    sourceName: 'Open-Meteo Real-Time',
    sourceUrl: 'https://open-meteo.com',
  };
}

export function buildOpenMeteoUrl(lat: number, lon: number): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'rain',
      'weather_code',
      'cloud_cover',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
    ].join(','),
    hourly: [
      'temperature_2m',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'wind_speed_10m',
      'uv_index',
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_probability_max',
      'precipitation_sum',
      'wind_speed_10m_max',
      'uv_index_max',
      'sunrise',
      'sunset',
    ].join(','),
    timezone: 'Asia/Jakarta',
    forecast_days: '7',
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

export function readCachedWeather(locationId?: string): RealtimeWeatherData | null {
  try {
    const raw = localStorage.getItem(STORAGE_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, RealtimeWeatherData>;
    const key = locationId || 'jatitujuh';
    return map[key] || null;
  } catch {
    return null;
  }
}

function writeCachedWeather(locationId: string, data: RealtimeWeatherData) {
  try {
    const raw = localStorage.getItem(STORAGE_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, RealtimeWeatherData>) : {};
    map[locationId] = data;
    localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchRealtimeWeather(
  location: WeatherLocation = WEATHER_LOCATION_PRESETS[0],
  options?: { force?: boolean }
): Promise<RealtimeWeatherData> {
  // Check fresh local cache when not forcing refresh
  if (!options?.force) {
    const cached = readCachedWeather(location.id);
    if (cached && cached.fetchedAtIso) {
      const age = Date.now() - new Date(cached.fetchedAtIso).getTime();
      if (age >= 0 && age < WEATHER_REFRESH_INTERVAL_MS) {
        return cached;
      }
    }
  }

  // 1) Try server proxy route first (provides shared server cache & avoids duplicate requests)
  try {
    const qs = new URLSearchParams({
      lat: location.lat.toFixed(4),
      lon: location.lon.toFixed(4),
      location: location.label,
      region: location.region,
      ...(options?.force ? { force: 'true' } : {}),
    });
    const res = await fetch(`/api/weather?${qs.toString()}`);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.toLowerCase().includes('application/json')) {
      const json = await res.json();
      if (json?.success && json?.data?.rawOpenMeteo) {
        const parsed = buildRealtimeWeatherFromOpenMeteo(json.data.rawOpenMeteo, location);
        writeCachedWeather(location.id, parsed);
        return parsed;
      }
      if (json?.success && json?.data?.hourly && typeof json.data.temperature === 'number') {
        const parsed = json.data as RealtimeWeatherData;
        writeCachedWeather(location.id, parsed);
        return parsed;
      }
    }
  } catch {
    // Continue to direct Open-Meteo fetch
  }

  // 2) Direct real-time Open-Meteo fetch (reliable client fallback)
  try {
    const url = buildOpenMeteoUrl(location.lat, location.lon);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = await res.json();
    const parsed = buildRealtimeWeatherFromOpenMeteo(raw, location);
    writeCachedWeather(location.id, parsed);
    return parsed;
  } catch (err) {
    const stale = readCachedWeather(location.id);
    if (stale) {
      return { ...stale, isCached: true };
    }
    throw err;
  }
}

export function getSavedWeatherLocation(): WeatherLocation {
  try {
    const raw = localStorage.getItem('FORESYNDO_WEATHER_LOCATION');
    if (raw) {
      const parsed = JSON.parse(raw) as WeatherLocation;
      if (parsed && typeof parsed.lat === 'number' && typeof parsed.lon === 'number') {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return WEATHER_LOCATION_PRESETS[0];
}

export function saveWeatherLocation(loc: WeatherLocation) {
  try {
    localStorage.setItem('FORESYNDO_WEATHER_LOCATION', JSON.stringify(loc));
    window.dispatchEvent(new CustomEvent('foresyndo-weather-location-changed', { detail: loc }));
  } catch {
    // ignore
  }
}
