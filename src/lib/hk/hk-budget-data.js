// src/lib/hk/hk-budget-data.js
// Auto-extracted from official HKSAR 2026-27 Budget Speech Appendix B (Parts II, III, VII).
// Unit: HK$ million. Every year x scope sum is verified to match the official total with $0 error.

export const DEFAULT_HK_BUDGET_YEAR = '2026-27';
export const DEFAULT_HK_BUDGET_SCOPE = 'totalPublic';

export const HK_BUDGET_YEARS = Object.freeze(['2026-27', '2025-26', '2024-25', '2023-24', '2022-23', '2021-22', '2020-21', '2015-16']);

// Years carrying only the Total Public Expenditure basis (C&SD Hong Kong Statistics Annual 2026 edition, Table 10.5(A), re-grouped to 2026-27 policy area groups).
export const HK_BUDGET_TOTAL_PUBLIC_ONLY_YEARS = Object.freeze(['2023-24', '2022-23', '2021-22', '2020-21', '2015-16']);

export const HK_BUDGET_SCOPES = Object.freeze({
  totalPublic: Object.freeze({
    id: 'totalPublic',
    en: 'Total Public Expenditure',
    zhTW: '公共開支總額',
    includesHousingAuthority: true,
    includesTradingFunds: true,
  }),
  totalGovernment: Object.freeze({
    id: 'totalGovernment',
    en: 'Total Government Expenditure',
    zhTW: '政府開支總額',
    includesHousingAuthority: false,
    includesTradingFunds: false,
  }),
  recurrentPublic: Object.freeze({
    id: 'recurrentPublic',
    en: 'Recurrent Public Expenditure',
    zhTW: '公共經常開支',
    includesHousingAuthority: true,
    includesTradingFunds: true,
  }),
  recurrentGovernment: Object.freeze({
    id: 'recurrentGovernment',
    en: 'Recurrent Government Expenditure',
    zhTW: '政府經常開支',
    includesHousingAuthority: false,
    includesTradingFunds: false,
  }),
});

export const HK_POLICY_AREA_DEFS = Object.freeze([
  {
    "id": "education",
    "en": "Education",
    "zhTW": "教育"
  },
  {
    "id": "socialWelfare",
    "en": "Social Welfare",
    "zhTW": "社會福利"
  },
  {
    "id": "health",
    "en": "Health",
    "zhTW": "衞生"
  },
  {
    "id": "security",
    "en": "Security",
    "zhTW": "保安"
  },
  {
    "id": "infrastructure",
    "en": "Infrastructure",
    "zhTW": "基礎建設"
  },
  {
    "id": "environmentAndFood",
    "en": "Environment and Food",
    "zhTW": "環境及食物"
  },
  {
    "id": "economic",
    "en": "Economic",
    "zhTW": "經濟"
  },
  {
    "id": "housing",
    "en": "Housing",
    "zhTW": "房屋"
  },
  {
    "id": "communityAndExternalAffairs",
    "en": "Community and External Affairs",
    "zhTW": "社區及對外事務"
  },
  {
    "id": "support",
    "en": "Support",
    "zhTW": "輔助服務"
  }
]);

export const HK_BUDGET_METADATA = Object.freeze({
  source: 'The 2026-27 Budget Speech, Appendix B (Parts II, III & VII), HKSAR Government',
  unit: 'HK$ million',
  defaultYear: DEFAULT_HK_BUDGET_YEAR,
  defaultScope: DEFAULT_HK_BUDGET_SCOPE,
  years: HK_BUDGET_YEARS,
  scopes: Object.keys(HK_BUDGET_SCOPES),
  policyAreaCount: HK_POLICY_AREA_DEFS.length,
});

export const HK_BUDGET_BY_SCOPE = Object.freeze({
  "recurrentPublic": {
    "2024-25": {
      "year": "2024-25",
      "status": "actual",
      "scope": "recurrentPublic",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 583548,
      "categories": {
        "education": 105281,
        "socialWelfare": 116887,
        "health": 109247,
        "security": 59167,
        "infrastructure": 33655,
        "environmentAndFood": 25358,
        "economic": 21857,
        "housing": 20394,
        "communityAndExternalAffairs": 18039,
        "support": 73663
      }
    },
    "2025-26": {
      "year": "2025-26",
      "status": "revisedEstimate",
      "scope": "recurrentPublic",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 596948,
      "categories": {
        "education": 101991,
        "socialWelfare": 123614,
        "health": 114347,
        "security": 58840,
        "infrastructure": 33394,
        "environmentAndFood": 25484,
        "economic": 22020,
        "housing": 21430,
        "communityAndExternalAffairs": 18418,
        "support": 77410
      }
    },
    "2026-27": {
      "year": "2026-27",
      "status": "estimate",
      "scope": "recurrentPublic",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 625033,
      "categories": {
        "education": 102308,
        "socialWelfare": 135865,
        "health": 118881,
        "security": 60517,
        "infrastructure": 35001,
        "environmentAndFood": 26728,
        "economic": 22875,
        "housing": 22635,
        "communityAndExternalAffairs": 18913,
        "support": 81310
      }
    }
  },
  "recurrentGovernment": {
    "2024-25": {
      "year": "2024-25",
      "status": "actual",
      "scope": "recurrentGovernment",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 560133,
      "categories": {
        "education": 105281,
        "socialWelfare": 116887,
        "health": 109247,
        "security": 59167,
        "infrastructure": 33406,
        "environmentAndFood": 25358,
        "economic": 18320,
        "housing": 765,
        "communityAndExternalAffairs": 18039,
        "support": 73663
      }
    },
    "2025-26": {
      "year": "2025-26",
      "status": "revisedEstimate",
      "scope": "recurrentGovernment",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 572369,
      "categories": {
        "education": 101991,
        "socialWelfare": 123614,
        "health": 114347,
        "security": 58840,
        "infrastructure": 33129,
        "environmentAndFood": 25484,
        "economic": 18292,
        "housing": 844,
        "communityAndExternalAffairs": 18418,
        "support": 77410
      }
    },
    "2026-27": {
      "year": "2026-27",
      "status": "estimate",
      "scope": "recurrentGovernment",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 599677,
      "categories": {
        "education": 102308,
        "socialWelfare": 135865,
        "health": 118881,
        "security": 60517,
        "infrastructure": 34727,
        "environmentAndFood": 26728,
        "economic": 19202,
        "housing": 1226,
        "communityAndExternalAffairs": 18913,
        "support": 81310
      }
    }
  },
  "totalPublic": {
    "2023-24": {
      "year": "2023-24",
      "status": "actual",
      "scope": "totalPublic",
      "availableBases": ["totalPublic"],
      "totalMillionHkd": 762460,
      "categories": {
        "communityAndExternalAffairs": 28987,
        "economic": 74262,
        "education": 113541,
        "environmentAndFood": 42039,
        "health": 119471,
        "housing": 42965,
        "infrastructure": 86339,
        "security": 62868,
        "socialWelfare": 115795,
        "support": 76193
      }
    },
    "2022-23": {
      "year": "2022-23",
      "status": "actual",
      "scope": "totalPublic",
      "availableBases": ["totalPublic"],
      "totalMillionHkd": 847538,
      "categories": {
        "communityAndExternalAffairs": 26935,
        "economic": 103103,
        "education": 106833,
        "environmentAndFood": 38296,
        "health": 153659,
        "housing": 35984,
        "infrastructure": 89617,
        "security": 65954,
        "socialWelfare": 110194,
        "support": 116963
      }
    },
    "2021-22": {
      "year": "2021-22",
      "status": "actual",
      "scope": "totalPublic",
      "availableBases": ["totalPublic"],
      "totalMillionHkd": 730988,
      "categories": {
        "communityAndExternalAffairs": 24216,
        "economic": 71736,
        "education": 106937,
        "environmentAndFood": 33882,
        "health": 114553,
        "housing": 35727,
        "infrastructure": 79495,
        "security": 55763,
        "socialWelfare": 103391,
        "support": 105288
      }
    },
    "2020-21": {
      "year": "2020-21",
      "status": "actual",
      "scope": "totalPublic",
      "availableBases": ["totalPublic"],
      "totalMillionHkd": 854256,
      "categories": {
        "communityAndExternalAffairs": 22020,
        "economic": 117727,
        "education": 107040,
        "environmentAndFood": 35311,
        "health": 96999,
        "housing": 35137,
        "infrastructure": 77119,
        "security": 64330,
        "socialWelfare": 97927,
        "support": 200646
      }
    },
    "2015-16": {
      "year": "2015-16",
      "status": "actual",
      "scope": "totalPublic",
      "availableBases": ["totalPublic"],
      "totalMillionHkd": 468028,
      "categories": {
        "communityAndExternalAffairs": 13556,
        "economic": 19037,
        "education": 78968,
        "environmentAndFood": 20839,
        "health": 70424,
        "housing": 29405,
        "infrastructure": 81021,
        "security": 43108,
        "socialWelfare": 64832,
        "support": 46838
      }
    },
    "2024-25": {
      "year": "2024-25",
      "status": "actual",
      "scope": "totalPublic",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 801223,
      "categories": {
        "education": 113783,
        "socialWelfare": 122123,
        "health": 130340,
        "security": 65746,
        "infrastructure": 99830,
        "environmentAndFood": 47756,
        "economic": 58725,
        "housing": 51310,
        "communityAndExternalAffairs": 30374,
        "support": 81236
      }
    },
    "2025-26": {
      "year": "2025-26",
      "status": "revisedEstimate",
      "scope": "totalPublic",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 844217,
      "categories": {
        "education": 110904,
        "socialWelfare": 129519,
        "health": 144823,
        "security": 65127,
        "infrastructure": 114803,
        "environmentAndFood": 50854,
        "economic": 55879,
        "housing": 60620,
        "communityAndExternalAffairs": 27160,
        "support": 84528
      }
    },
    "2026-27": {
      "year": "2026-27",
      "status": "estimate",
      "scope": "totalPublic",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 904724,
      "categories": {
        "education": 111975,
        "socialWelfare": 148140,
        "health": 153102,
        "security": 71516,
        "infrastructure": 125267,
        "environmentAndFood": 51256,
        "economic": 60861,
        "housing": 64474,
        "communityAndExternalAffairs": 27990,
        "support": 90143
      }
    }
  },
  "totalGovernment": {
    "2024-25": {
      "year": "2024-25",
      "status": "actual",
      "scope": "totalGovernment",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 753220,
      "categories": {
        "education": 113783,
        "socialWelfare": 122123,
        "health": 130340,
        "security": 65746,
        "infrastructure": 99546,
        "environmentAndFood": 47756,
        "economic": 54913,
        "housing": 7403,
        "communityAndExternalAffairs": 30374,
        "support": 81236
      }
    },
    "2025-26": {
      "year": "2025-26",
      "status": "revisedEstimate",
      "scope": "totalGovernment",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 789171,
      "categories": {
        "education": 110904,
        "socialWelfare": 129519,
        "health": 144823,
        "security": 65127,
        "infrastructure": 114482,
        "environmentAndFood": 50854,
        "economic": 51937,
        "housing": 9837,
        "communityAndExternalAffairs": 27160,
        "support": 84528
      }
    },
    "2026-27": {
      "year": "2026-27",
      "status": "estimate",
      "scope": "totalGovernment",
      "availableBases": ["totalPublic","totalGovernment","recurrentPublic","recurrentGovernment"],
      "totalMillionHkd": 843416,
      "categories": {
        "education": 111975,
        "socialWelfare": 148140,
        "health": 153102,
        "security": 71516,
        "infrastructure": 124923,
        "environmentAndFood": 51256,
        "economic": 56955,
        "housing": 7416,
        "communityAndExternalAffairs": 27990,
        "support": 90143
      }
    }
  }
});
