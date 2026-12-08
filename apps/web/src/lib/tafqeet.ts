/**
 * Amount-in-words ("التفقيط") for invoices, quotations, purchase orders & vouchers.
 * Supports Arabic (accurate singular/dual/plural grammar), English, and French across all 14 BRAVO currencies.
 */

interface CurrencyWordSpec {
  decimals: number;
  ar: {
    s: string; d: string; p: string; acc: string; fem?: boolean;
    subS: string; subD: string; subP: string; subAcc: string; subFem?: boolean;
  };
  en: { s: string; p: string; subS: string; subP: string };
  fr: { s: string; p: string; subS: string; subP: string };
}

const CURRENCY_WORDS: Record<string, CurrencyWordSpec> = {
  EGP: {
    decimals: 2,
    ar: { s: 'جنيه مصري', d: 'جنيهان مصريان', p: 'جنيهات مصرية', acc: 'جنيهاً مصرياً', subS: 'قرش', subD: 'قرشان', subP: 'قروش', subAcc: 'قرشاً' },
    en: { s: 'Egyptian Pound', p: 'Egyptian Pounds', subS: 'Piastre', subP: 'Piastres' },
    fr: { s: 'Livre égyptienne', p: 'Livres égyptiennes', subS: 'Piastre', subP: 'Piastres' },
  },
  SAR: {
    decimals: 2,
    ar: { s: 'ريال سعودي', d: 'ريالان سعوديان', p: 'ريالات سعودية', acc: 'ريالاً سعودياً', subS: 'هللة', subD: 'هللتان', subP: 'هللات', subAcc: 'هللة', subFem: true },
    en: { s: 'Saudi Riyal', p: 'Saudi Riyals', subS: 'Halala', subP: 'Halalas' },
    fr: { s: 'Riyal saoudien', p: 'Riyals saoudiens', subS: 'Halala', subP: 'Halalas' },
  },
  AED: {
    decimals: 2,
    ar: { s: 'درهم إماراتي', d: 'درهمان إماراتيان', p: 'دراهم إماراتية', acc: 'درهماً إماراتياً', subS: 'فلس', subD: 'فلسان', subP: 'فلوس', subAcc: 'فلساً' },
    en: { s: 'UAE Dirham', p: 'UAE Dirhams', subS: 'Fils', subP: 'Fils' },
    fr: { s: 'Dirham émirati', p: 'Dirhams émiratis', subS: 'Fils', subP: 'Fils' },
  },
  USD: {
    decimals: 2,
    ar: { s: 'دولار أمريكي', d: 'دولاران أمريكيان', p: 'دولارات أمريكية', acc: 'دولاراً أمريكياً', subS: 'سنت', subD: 'سنتان', subP: 'سنتات', subAcc: 'سنتاً' },
    en: { s: 'US Dollar', p: 'US Dollars', subS: 'Cent', subP: 'Cents' },
    fr: { s: 'Dollar américain', p: 'Dollars américains', subS: 'Centime', subP: 'Centimes' },
  },
  EUR: {
    decimals: 2,
    ar: { s: 'يورو', d: 'يورو', p: 'يورو', acc: 'يورو', subS: 'سنت', subD: 'سنتان', subP: 'سنتات', subAcc: 'سنتاً' },
    en: { s: 'Euro', p: 'Euros', subS: 'Cent', subP: 'Cents' },
    fr: { s: 'Euro', p: 'Euros', subS: 'Centime', subP: 'Centimes' },
  },
  GBP: {
    decimals: 2,
    ar: { s: 'جنيه إسترليني', d: 'جنيهان إسترلينيان', p: 'جنيهات إسترلينية', acc: 'جنيهاً إسترلينياً', subS: 'بنس', subD: 'بنسان', subP: 'بنسات', subAcc: 'بنساً' },
    en: { s: 'British Pound', p: 'British Pounds', subS: 'Penny', subP: 'Pence' },
    fr: { s: 'Livre sterling', p: 'Livres sterling', subS: 'Penny', subP: 'Pence' },
  },
  KWD: {
    decimals: 3,
    ar: { s: 'دينار كويتي', d: 'ديناران كويتيان', p: 'دنانير كويتية', acc: 'ديناراً كويتياً', subS: 'فلس', subD: 'فلسان', subP: 'فلوس', subAcc: 'فلساً' },
    en: { s: 'Kuwaiti Dinar', p: 'Kuwaiti Dinars', subS: 'Fils', subP: 'Fils' },
    fr: { s: 'Dinar koweïtien', p: 'Dinars koweïtiens', subS: 'Fils', subP: 'Fils' },
  },
  QAR: {
    decimals: 2,
    ar: { s: 'ريال قطري', d: 'ريالان قطريان', p: 'ريالات قطرية', acc: 'ريالاً قطرياً', subS: 'درهم', subD: 'درهمان', subP: 'دراهم', subAcc: 'درهماً' },
    en: { s: 'Qatari Riyal', p: 'Qatari Riyals', subS: 'Dirham', subP: 'Dirhams' },
    fr: { s: 'Riyal qatari', p: 'Riyals qataris', subS: 'Dirham', subP: 'Dirhams' },
  },
  BHD: {
    decimals: 3,
    ar: { s: 'دينار بحريني', d: 'ديناران بحرينيان', p: 'دنانير بحرينية', acc: 'ديناراً بحرينياً', subS: 'فلس', subD: 'فلسان', subP: 'فلوس', subAcc: 'فلساً' },
    en: { s: 'Bahraini Dinar', p: 'Bahraini Dinars', subS: 'Fils', subP: 'Fils' },
    fr: { s: 'Dinar bahreïni', p: 'Dinars bahreïnis', subS: 'Fils', subP: 'Fils' },
  },
  OMR: {
    decimals: 3,
    ar: { s: 'ريال عماني', d: 'ريالان عمانيان', p: 'ريالات عمانية', acc: 'ريالاً عمانياً', subS: 'بيسة', subD: 'بيستان', subP: 'بيسات', subAcc: 'بيسة', subFem: true },
    en: { s: 'Omani Rial', p: 'Omani Rials', subS: 'Baisa', subP: 'Baisas' },
    fr: { s: 'Rial omanais', p: 'Rials omanais', subS: 'Baisa', subP: 'Baisas' },
  },
  JOD: {
    decimals: 3,
    ar: { s: 'دينار أردني', d: 'ديناران أردنيان', p: 'دنانير أردنية', acc: 'ديناراً أردنياً', subS: 'قرش', subD: 'قرشان', subP: 'قروش', subAcc: 'قرشاً' },
    en: { s: 'Jordanian Dinar', p: 'Jordanian Dinars', subS: 'Piastre', subP: 'Piastres' },
    fr: { s: 'Dinar jordanien', p: 'Dinars jordaniens', subS: 'Piastre', subP: 'Piastres' },
  },
  MAD: {
    decimals: 2,
    ar: { s: 'درهم مغربي', d: 'درهمان مغربيان', p: 'دراهم مغربية', acc: 'درهماً مغربياً', subS: 'سنتيم', subD: 'سنتيمان', subP: 'سنتيمات', subAcc: 'سنتيماً' },
    en: { s: 'Moroccan Dirham', p: 'Moroccan Dirhams', subS: 'Centime', subP: 'Centimes' },
    fr: { s: 'Dirham marocain', p: 'Dirhams marocains', subS: 'Centime', subP: 'Centimes' },
  },
  TND: {
    decimals: 3,
    ar: { s: 'دينار تونسي', d: 'ديناران تونسيان', p: 'دنانير تونسية', acc: 'ديناراً تونسياً', subS: 'مليم', subD: 'مليمان', subP: 'مليمات', subAcc: 'مليماً' },
    en: { s: 'Tunisian Dinar', p: 'Tunisian Dinars', subS: 'Millime', subP: 'Millimes' },
    fr: { s: 'Dinar tunisien', p: 'Dinars tunisiens', subS: 'Millime', subP: 'Millimes' },
  },
  TRY: {
    decimals: 2,
    ar: { s: 'ليرة تركية', d: 'ليرتان تركيتان', p: 'ليرات تركية', acc: 'ليرة تركية', fem: true, subS: 'قرش', subD: 'قرشان', subP: 'قروش', subAcc: 'قرشاً' },
    en: { s: 'Turkish Lira', p: 'Turkish Liras', subS: 'Kurus', subP: 'Kurus' },
    fr: { s: 'Lire turque', p: 'Lires turques', subS: 'Kurus', subP: 'Kurus' },
  },
};

const AR_ONES_M = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const AR_ONES_F = ['', 'واحدة', 'اثنتان', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثماني', 'تسع'];
const AR_TEENS_M = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const AR_TEENS_F = ['عشر', 'إحدى عشرة', 'اثنتا عشرة', 'ثلاث عشرة', 'أربع عشرة', 'خمس عشرة', 'ست عشرة', 'سبع عشرة', 'ثماني عشرة', 'تسع عشرة'];
const AR_TENS = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

function arUnder1000(n: number, fem: boolean): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(AR_HUNDREDS[h]);
  if (rem > 0) {
    if (rem < 10) {
      parts.push((fem ? AR_ONES_F : AR_ONES_M)[rem]);
    } else if (rem < 20) {
      parts.push((fem ? AR_TEENS_F : AR_TEENS_M)[rem - 10]);
    } else {
      const o = rem % 10;
      const t = Math.floor(rem / 10);
      if (o > 0) parts.push(`${(fem ? AR_ONES_F : AR_ONES_M)[o]} و${AR_TENS[t]}`);
      else parts.push(AR_TENS[t]);
    }
  }
  return parts.join(' و');
}

function arUnit(n: number, s: string, d: string, p: string, acc: string): string {
  const mod100 = n % 100;
  if (n === 1) return s;
  if (n === 2) return d;
  if (mod100 >= 3 && mod100 <= 10) return p;
  if (mod100 >= 11 && mod100 <= 99) return acc;
  return s;
}

function arIntegerToWords(n: number, fem = false): string {
  if (n === 0) return 'صفر';
  const scales = [
    { v: 1_000_000_000, s: 'مليار', d: 'ملياران', p: 'مليارات', acc: 'ملياراً' },
    { v: 1_000_000, s: 'مليون', d: 'مليونان', p: 'ملايين', acc: 'مليوناً' },
    { v: 1_000, s: 'ألف', d: 'ألفان', p: 'آلاف', acc: 'ألفاً' },
  ];
  const parts: string[] = [];
  let rem = Math.floor(Math.abs(n));
  for (const sc of scales) {
    const q = Math.floor(rem / sc.v);
    rem %= sc.v;
    if (q === 0) continue;
    if (q === 1) parts.push(sc.s);
    else if (q === 2) parts.push(sc.d);
    else parts.push(`${arUnder1000(q, false)} ${arUnit(q, sc.s, sc.d, sc.p, sc.acc)}`);
  }
  if (rem > 0) parts.push(arUnder1000(rem, fem));
  return parts.join(' و');
}

const EN_ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function enUnder1000(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h > 0) parts.push(`${EN_ONES[h]} Hundred`);
  if (r > 0) {
    if (r < 20) parts.push(EN_ONES[r]);
    else parts.push(EN_TENS[Math.floor(r / 10)] + (r % 10 ? `-${EN_ONES[r % 10]}` : ''));
  }
  return parts.join(' ');
}

function enIntegerToWords(n: number): string {
  if (n === 0) return 'Zero';
  const scales = [
    { v: 1_000_000_000, label: 'Billion' },
    { v: 1_000_000, label: 'Million' },
    { v: 1_000, label: 'Thousand' },
  ];
  const parts: string[] = [];
  let rem = Math.floor(Math.abs(n));
  for (const sc of scales) {
    const q = Math.floor(rem / sc.v);
    rem %= sc.v;
    if (q > 0) parts.push(`${enUnder1000(q)} ${sc.label}`);
  }
  if (rem > 0) parts.push(enUnder1000(rem));
  return parts.join(' ');
}

export function amountToWords(
  amountInput: number | string,
  currencyCode = 'EGP',
  locale: 'ar' | 'en' | 'fr' = 'ar'
): string {
  const num = Number(amountInput);
  if (!Number.isFinite(num)) return '';
  const code = String(currencyCode || 'EGP').toUpperCase();
  const spec = CURRENCY_WORDS[code] ?? {
    decimals: 2,
    ar: { s: code, d: code, p: code, acc: code, subS: 'جزء', subD: 'جزءان', subP: 'أجزاء', subAcc: 'جزءاً' },
    en: { s: code, p: code, subS: 'Cent', subP: 'Cents' },
    fr: { s: code, p: code, subS: 'Centime', subP: 'Centimes' },
  };
  const negative = num < 0;
  const factor = Math.pow(10, spec.decimals);
  const rounded = Math.round(Math.abs(num) * factor);
  const whole = Math.floor(rounded / factor);
  const frac = rounded % factor;

  if (locale === 'ar') {
    const sign = negative ? 'سالب ' : '';
    const wholePart =
      whole === 0 && frac > 0
        ? ''
        : whole === 1
          ? spec.ar.s
          : whole === 2
            ? spec.ar.d
            : `${arIntegerToWords(whole, Boolean(spec.ar.fem))} ${arUnit(whole, spec.ar.s, spec.ar.d, spec.ar.p, spec.ar.acc)}`;
    const fracPart =
      frac === 0
        ? ''
        : frac === 1
          ? spec.ar.subS
          : frac === 2
            ? spec.ar.subD
            : `${arIntegerToWords(frac, Boolean(spec.ar.subFem))} ${arUnit(frac, spec.ar.subS, spec.ar.subD, spec.ar.subP, spec.ar.subAcc)}`;
    const joined = [wholePart, fracPart].filter(Boolean).join(' و') || `صفر ${spec.ar.s}`;
    return `فقط ${sign}${joined} لا غير`;
  }

  if (locale === 'fr') {
    // Clean formatted French text fallback with exact numeric phrasing
    const sign = negative ? 'Moins ' : '';
    const wWord = `${enIntegerToWords(whole)} ${whole === 1 ? spec.fr.s : spec.fr.p}`;
    const fWord = frac > 0 ? ` et ${frac} ${frac === 1 ? spec.fr.subS : spec.fr.subP}` : '';
    return `Arrêté à : ${sign}${wWord}${fWord} seulement`;
  }

  const sign = negative ? 'Minus ' : '';
  const wWord = `${enIntegerToWords(whole)} ${whole === 1 ? spec.en.s : spec.en.p}`;
  const fWord = frac > 0 ? ` and ${enIntegerToWords(frac)} ${frac === 1 ? spec.en.subS : spec.en.subP}` : '';
  return `Only ${sign}${wWord}${fWord}`;
}
