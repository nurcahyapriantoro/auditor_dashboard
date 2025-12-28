const EXACT_DIRECTORATE_ALIASES: Record<string, string> = {
  "top management": "Top Management",
  "direktorat manajemen risiko": "Manajemen Risiko",
  "direktorat perencanaan bisnis": "Perencanaan Bisnis",
  "direktorat tanker minyak mentah & minyak bumi": "Tanker Minyak Mentah & Minyak Bumi",
  "direktorat gas, petrokimia & bisnis baru": "Gas, Petrokimia & New Business",
  "direktorat gas, petrokimia &bisnis baru": "Gas, Petrokimia & New Business",
  "direktorat armada": "Armada",
  "direktorat keuangan": "Keuangan",
  "direktorat sdm & penunjang bisnis (human capital & business support)": "Human Capital & Business",
  "fungsi korporat & pendukung lainnya": "Corporate & Support",
  "entitas anak perusahaan": "Subsidiaries",
};

const DIRECTORATE_GROUP_KEYWORDS = [
  {
    label: "Manajemen Risiko",
    keywords: [
      "direktur manajemen risiko",
      "vp operational & project risk management",
      "vp risk strategy & governance",
    ],
  },
  {
    label: "Perencanaan Bisnis",
    keywords: [
      "direktur perencanaan bisnis",
      "vp strategic planning & investment management",
      "vp business development",
      "vp sustainability",
      "vp sustainabillity",
    ],
  },
  {
    label: "Tanker Minyak Mentah & Minyak Bumi",
    keywords: [
      "direktur tanker minyak mentah & minyak bumi",
      "vp crude & dirty petroleum tanker",
      "vp clean petroleum tanker",
      "vp tanker opt., performance & solution",
      "manager claim & post fixture",
      "manager bunker, agency & performance",
    ],
  },
  {
    label: "Gas, Petrokimia & New Business",
    keywords: [
      "direktur gas, petrokimia & bisnis baru",
      "vp gas",
      "vp petrochemical & new business",
      "vp marine & terminal services",
      "manager optimization, performance & solution",
    ],
  },
  {
    label: "Armada",
    keywords: [
      "direktur armada",
      "vp technical fleet management",
      "manager fleet technical performance",
      "manager fleet financial performance",
      "vp fleet performance & crewing management",
      "manager tanker & offshore project",
      "manager lpsq",
      "vp fleet",
    ],
  },
  {
    label: "Keuangan",
    keywords: [
      "direktur keuangan",
      "vp controller",
      "vp financing, tax, & treasury",
      "vp policy & risk management",
      "manager policy development & assurance",
    ],
  },
  {
    label: "Human Capital & Business",
    keywords: [
      "direktur sdm & penunjang bisnis",
      "vp human capital",
      "manager hc operation",
      "manager hc business partner",
      "manager hc strategic",
      "manager organization & culture management",
      "vp procurement & asset management",
      "manager procurement",
      "manager asset management",
      "vp ict",
      "manager ict business solution support",
    ],
  },
].map((group) => ({
  label: group.label,
  keywords: group.keywords.map((keyword) => keyword.toLowerCase()),
}));

const normalizeSpaces = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * Normalizes and shortens long-form directorate names for UI display.
 */
export function formatDirectorateLabel(value?: string | null, fallback = "-"): string {
  if (!value) return fallback;
  const normalized = normalizeSpaces(value);
  if (!normalized) return fallback;
  const lookupKey = normalized.toLowerCase();
  if (EXACT_DIRECTORATE_ALIASES[lookupKey]) {
    return EXACT_DIRECTORATE_ALIASES[lookupKey];
  }

  for (const group of DIRECTORATE_GROUP_KEYWORDS) {
    if (group.keywords.some((keyword) => lookupKey.includes(keyword))) {
      return group.label;
    }
  }

  let label = normalized
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s*&\s*/g, " & ")
    .replace(/\s*\/\s*/g, " / ");

  label = label.replace(/^(Direktorat|Directorate)\s+/i, "");

  label = label
    .replace(/Bisnis Baru/gi, "New Business")
    .replace(/Manajemen Risiko/gi, "Manajemen Risiko")
    .replace(/Perencanaan Bisnis/gi, "Perencanaan Bisnis")
    .replace(/Tanker Minyak Mentah & Minyak Bumi/gi, "Tanker Minyak Mentah & Minyak Bumi")
    .replace(/SDM/gi, "Human Capital")
    .replace(/Penunjang Bisnis/gi, "Business")
    .replace(/Fungsi Korporat & Pendukung Lainnya/gi, "Corporate & Support")
    .replace(/Entitas Anak Perusahaan/gi, "Subsidiaries");

  const cleaned = label.trim();
  return cleaned.length ? cleaned : fallback;
}
