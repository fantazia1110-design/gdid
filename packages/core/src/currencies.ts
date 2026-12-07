import { toDec, mul, div, roundMoney, roundRate } from './math';
import { parseLocalizedNumber } from './localization';

export interface CurrencyDefinition {
  code: string;
  symbol: string;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  decimals: number;
  defaultRateToUsd: string;
}

export const WORLD_CURRENCIES: CurrencyDefinition[] = [
  { code: 'EGP', symbol: 'ج.م', nameAr: 'جنيه مصري', nameEn: 'Egyptian Pound', nameFr: 'Livre égyptienne', decimals: 2, defaultRateToUsd: '49.250000' },
  { code: 'USD', symbol: '$', nameAr: 'دولار أمريكي', nameEn: 'US Dollar', nameFr: 'Dollar américain', decimals: 2, defaultRateToUsd: '1.000000' },
  { code: 'EUR', symbol: '€', nameAr: 'يورو', nameEn: 'Euro', nameFr: 'Euro', decimals: 2, defaultRateToUsd: '0.920000' },
  { code: 'SAR', symbol: 'ر.س', nameAr: 'ريال سعودي', nameEn: 'Saudi Riyal', nameFr: 'Riyal saoudien', decimals: 2, defaultRateToUsd: '3.750000' },
  { code: 'AED', symbol: 'د.إ', nameAr: 'درهم إماراتي', nameEn: 'UAE Dirham', nameFr: 'Dirham des EAU', decimals: 2, defaultRateToUsd: '3.672500' },
  { code: 'KWD', symbol: 'د.ك', nameAr: 'دينار كويتي', nameEn: 'Kuwaiti Dinar', nameFr: 'Dinar koweïtien', decimals: 3, defaultRateToUsd: '0.307000' },
  { code: 'QAR', symbol: 'ر.ق', nameAr: 'ريال قطري', nameEn: 'Qatari Riyal', nameFr: 'Riyal qatari', decimals: 2, defaultRateToUsd: '3.640000' },
  { code: 'BHD', symbol: 'د.ب', nameAr: 'دينار بحريني', nameEn: 'Bahraini Dinar', nameFr: 'Dinar bahreïni', decimals: 3, defaultRateToUsd: '0.376000' },
  { code: 'OMR', symbol: 'ر.ع', nameAr: 'ريال عماني', nameEn: 'Omani Rial', nameFr: 'Rial omanais', decimals: 3, defaultRateToUsd: '0.384500' },
  { code: 'JOD', symbol: 'د.أ', nameAr: 'دينار أردني', nameEn: 'Jordanian Dinar', nameFr: 'Dinar jordanien', decimals: 3, defaultRateToUsd: '0.709000' },
  { code: 'MAD', symbol: 'د.م', nameAr: 'درهم مغربي', nameEn: 'Moroccan Dirham', nameFr: 'Dirham marocain', decimals: 2, defaultRateToUsd: '9.850000' },
  { code: 'GBP', symbol: '£', nameAr: 'جنيه إسترليني', nameEn: 'British Pound', nameFr: 'Livre sterling', decimals: 2, defaultRateToUsd: '0.790000' },
  { code: 'TRY', symbol: '₺', nameAr: 'ليرة تركية', nameEn: 'Turkish Lira', nameFr: 'Livre turque', decimals: 2, defaultRateToUsd: '34.500000' },
  { code: 'CHF', symbol: 'CHF', nameAr: 'فرنك سويسري', nameEn: 'Swiss Franc', nameFr: 'Franc suisse', decimals: 2, defaultRateToUsd: '0.880000' },
];

export interface CountryDefinition {
  code: string;
  flag: string;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  dialCode: string;
  timezone: string;
  defaultCurrency: string;
  dateFormat: string;
  defaultVatPct: string;
}

export const WORLD_COUNTRIES: CountryDefinition[] = [
  { code: 'EG', flag: '🇪🇬', nameAr: 'مصر', nameEn: 'Egypt', nameFr: 'Égypte', dialCode: '+20', timezone: 'Africa/Cairo', defaultCurrency: 'EGP', dateFormat: 'DD/MM/YYYY', defaultVatPct: '14' },
  { code: 'SA', flag: '🇸🇦', nameAr: 'السعودية', nameEn: 'Saudi Arabia', nameFr: 'Arabie saoudite', dialCode: '+966', timezone: 'Asia/Riyadh', defaultCurrency: 'SAR', dateFormat: 'DD/MM/YYYY', defaultVatPct: '15' },
  { code: 'AE', flag: '🇦🇪', nameAr: 'الإمارات', nameEn: 'United Arab Emirates', nameFr: 'Émirats arabes unis', dialCode: '+971', timezone: 'Asia/Dubai', defaultCurrency: 'AED', dateFormat: 'DD/MM/YYYY', defaultVatPct: '5' },
  { code: 'KW', flag: '🇰🇼', nameAr: 'الكويت', nameEn: 'Kuwait', nameFr: 'Koweït', dialCode: '+965', timezone: 'Asia/Kuwait', defaultCurrency: 'KWD', dateFormat: 'DD/MM/YYYY', defaultVatPct: '0' },
  { code: 'QA', flag: '🇶🇦', nameAr: 'قطر', nameEn: 'Qatar', nameFr: 'Qatar', dialCode: '+974', timezone: 'Asia/Qatar', defaultCurrency: 'QAR', dateFormat: 'DD/MM/YYYY', defaultVatPct: '0' },
  { code: 'JO', flag: '🇯🇴', nameAr: 'الأردن', nameEn: 'Jordan', nameFr: 'Jordanie', dialCode: '+962', timezone: 'Asia/Amman', defaultCurrency: 'JOD', dateFormat: 'DD/MM/YYYY', defaultVatPct: '16' },
  { code: 'MA', flag: '🇲🇦', nameAr: 'المغرب', nameEn: 'Morocco', nameFr: 'Maroc', dialCode: '+212', timezone: 'Africa/Casablanca', defaultCurrency: 'MAD', dateFormat: 'DD/MM/YYYY', defaultVatPct: '20' },
  { code: 'OM', flag: '🇴🇲', nameAr: 'عُمان', nameEn: 'Oman', nameFr: 'Oman', dialCode: '+968', timezone: 'Asia/Muscat', defaultCurrency: 'OMR', dateFormat: 'DD/MM/YYYY', defaultVatPct: '5' },
  { code: 'BH', flag: '🇧🇭', nameAr: 'البحرين', nameEn: 'Bahrain', nameFr: 'Bahreïn', dialCode: '+973', timezone: 'Asia/Bahrain', defaultCurrency: 'BHD', dateFormat: 'DD/MM/YYYY', defaultVatPct: '10' },
  { code: 'FR', flag: '🇫🇷', nameAr: 'فرنسا', nameEn: 'France', nameFr: 'France', dialCode: '+33', timezone: 'Europe/Paris', defaultCurrency: 'EUR', dateFormat: 'DD/MM/YYYY', defaultVatPct: '20' },
  { code: 'GB', flag: '🇬🇧', nameAr: 'المملكة المتحدة', nameEn: 'United Kingdom', nameFr: 'Royaume-Uni', dialCode: '+44', timezone: 'Europe/London', defaultCurrency: 'GBP', dateFormat: 'DD/MM/YYYY', defaultVatPct: '20' },
  { code: 'US', flag: '🇺🇸', nameAr: 'الولايات المتحدة', nameEn: 'United States', nameFr: 'États-Unis', dialCode: '+1', timezone: 'America/New_York', defaultCurrency: 'USD', dateFormat: 'MM/DD/YYYY', defaultVatPct: '0' },
  { code: 'TR', flag: '🇹🇷', nameAr: 'تركيا', nameEn: 'Turkey', nameFr: 'Turquie', dialCode: '+90', timezone: 'Europe/Istanbul', defaultCurrency: 'TRY', dateFormat: 'DD.MM.YYYY', defaultVatPct: '20' },
  { code: 'DE', flag: '🇩🇪', nameAr: 'ألمانيا', nameEn: 'Germany', nameFr: 'Allemagne', dialCode: '+49', timezone: 'Europe/Berlin', defaultCurrency: 'EUR', dateFormat: 'DD.MM.YYYY', defaultVatPct: '19' },
];

export function getDefaultUsdRatesMap(): Record<string, number> {
  const map: Record<string, number> = { USD: 1 };
  for (const c of WORLD_CURRENCIES) {
    map[c.code] = Number(c.defaultRateToUsd) || 1;
  }
  return map;
}

export function convertViaUsd(
  amount: string | number | null | undefined,
  fromCode: string,
  toCode: string,
  usdRates: Record<string, number>
): number {
  const num = parseLocalizedNumber(amount, Number.NaN);
  if (!Number.isFinite(num)) return 0;
  const from = (fromCode || 'EGP').toUpperCase();
  const to = (toCode || from).toUpperCase();
  if (from === to) return num;
  const fromPerUsd = from === 'USD' ? 1 : Number(usdRates[from]);
  const toPerUsd = to === 'USD' ? 1 : Number(usdRates[to]);
  if (!Number.isFinite(fromPerUsd) || fromPerUsd <= 0 || !Number.isFinite(toPerUsd) || toPerUsd <= 0) {
    return num;
  }
  return (num / fromPerUsd) * toPerUsd;
}

export function convertCurrencyAmount(
  amount: string | number,
  fromRateToBase: string | number,
  toRateToBase: string | number,
  decimals = 4
): { amount: string; effectiveRate: string } {
  // rateToBase = how many base currency units equal 1 unit of this currency
  const baseAmt = mul(toDec(amount), toDec(fromRateToBase));
  const targetAmt = div(baseAmt, toDec(toRateToBase));
  const effRate = div(toDec(fromRateToBase), toDec(toRateToBase));
  return {
    amount: roundMoney(targetAmt, decimals),
    effectiveRate: roundRate(effRate, 6),
  };
}
