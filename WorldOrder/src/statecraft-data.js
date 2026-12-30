/**
 * Static reference data for the national-governance expansion.
 * Publicly documented anchors are deliberately coarse. Where an exact
 * authoritative figure is not bundled, indicators are transparent modeled
 * estimates derived from observed country data and marked as such in the UI.
 */

export const MINISTRY_DEFS = Object.freeze([
  { id: 'finance', name: 'Finance', icon: 'treasury', domain: 'fiscal', priorityPool: ['Fiscal consolidation', 'Debt sustainability', 'Tax administration', 'Budget transparency'], legacyGroup: 'welfare', color: '#D5AC68' },
  { id: 'economy', name: 'Economy, Industry & Trade', icon: 'economy', domain: 'economy', priorityPool: ['Industrial competitiveness', 'SME growth', 'Export diversification', 'Investment climate'], legacyGroup: 'welfare', color: '#6C9BC8' },
  { id: 'foreign-affairs', name: 'Foreign Affairs', icon: 'diplomacy', domain: 'diplomacy', priorityPool: ['Regional partnerships', 'Alliance management', 'Trade diplomacy', 'Consular protection'], legacyGroup: 'welfare', color: '#7FA7B8' },
  { id: 'defense', name: 'Defense', icon: 'military', domain: 'military', priorityPool: ['Readiness & maintenance', 'Air defense modernization', 'Domestic defense industry', 'Alliance interoperability'], legacyGroup: 'defense', color: '#B77C6E' },
  { id: 'internal-affairs', name: 'Internal Affairs', icon: 'shield', domain: 'security', priorityPool: ['Public order', 'Policing capacity', 'Community trust', 'Emergency response'], legacyGroup: 'welfare', color: '#7E8E9F' },
  { id: 'justice', name: 'Justice', icon: 'scale', domain: 'judiciary', priorityPool: ['Rule of law', 'Court efficiency', 'Anti-corruption', 'Legal aid'], legacyGroup: 'welfare', color: '#A5987C' },
  { id: 'education', name: 'Education', icon: 'university', domain: 'education', priorityPool: ['Teacher quality', 'Vocational skills', 'School infrastructure', 'Higher education access'], legacyGroup: 'education', color: '#6C9BC8' },
  { id: 'health', name: 'Health', icon: 'hospital', domain: 'healthcare', priorityPool: ['Hospital capacity', 'Primary care access', 'Public health preparedness', 'Medical workforce'], legacyGroup: 'healthcare', color: '#8DB59B' },
  { id: 'energy', name: 'Energy', icon: 'power', domain: 'energy', priorityPool: ['Energy security', 'Grid reliability', 'Renewable transition', 'Fuel affordability'], legacyGroup: 'energy', color: '#D5AC68' },
  { id: 'infrastructure', name: 'Infrastructure', icon: 'infrastructure', domain: 'regional', priorityPool: ['Transport corridors', 'Water systems', 'Digital networks', 'Regional equity'], legacyGroup: 'infrastructure', color: '#A5987C' },
  { id: 'environment', name: 'Environment', icon: 'layers', domain: 'environment', priorityPool: ['Water resilience', 'Pollution control', 'Disaster prevention', 'Ecosystem restoration'], legacyGroup: 'energy', color: '#8DB59B' },
  { id: 'agriculture', name: 'Agriculture', icon: 'industry', domain: 'agriculture', priorityPool: ['Food security', 'Irrigation & water', 'Rural incomes', 'Climate-smart farming'], legacyGroup: 'agriculture', color: '#D5AC68' },
  { id: 'transport', name: 'Transport', icon: 'road', domain: 'transport', priorityPool: ['Road safety', 'Rail modernization', 'Port & airport access', 'Logistics efficiency'], legacyGroup: 'transportation', color: '#7E8E9F' },
  { id: 'science', name: 'Science & Technology', icon: 'technology', domain: 'science', priorityPool: ['Research funding', 'AI & digital economy', 'University partnerships', 'Innovation commercialization'], legacyGroup: 'science', color: '#6C9BC8' },
  { id: 'tourism', name: 'Tourism', icon: 'flag', domain: 'tourism', priorityPool: ['Visitor connectivity', 'Cultural attractions', 'Hotel capacity', 'Sustainable tourism'], legacyGroup: 'welfare', color: '#D5AC68' },
  { id: 'culture', name: 'Culture', icon: 'university', domain: 'culture', priorityPool: ['Cultural exports', 'Language & exchanges', 'Heritage protection', 'International events'], legacyGroup: 'welfare', color: '#A5987C' },
  { id: 'migration', name: 'Migration & Humanitarian Affairs', icon: 'population', domain: 'migration', priorityPool: ['Reception capacity', 'Labor migration', 'Refugee integration', 'Border management'], legacyGroup: 'welfare', color: '#7FA7B8' }
]);

export const LEGACY_GROUPS = Object.freeze({
  defense: ['defense'],
  education: ['education'],
  healthcare: ['health'],
  infrastructure: ['infrastructure'],
  transportation: ['transport'],
  energy: ['energy', 'environment'],
  agriculture: ['agriculture'],
  science: ['science'],
  welfare: ['finance', 'economy', 'foreign-affairs', 'internal-affairs', 'justice', 'migration', 'culture', 'tourism']
});

export const AUTHORITY_MODELS = Object.freeze({
  presidential: {
    id: 'presidential', label: 'Presidential republic', playerRole: 'President', canAppoint: true, canDismiss: true,
    canOverrule: true, overruleScope: 'executive agencies within law', majorApproval: 'president',
    parliamentRole: 'approves budget and legislation', specialUnitAuthorization: 'executive',
    canDirectCentralBank: false, judicialAppointment: 'president with legislative confirmation',
    note: 'The president appoints and directs ministers, may reject or modify major proposals, and retains exceptional special-unit authorization where the legal framework permits.'
  },
  'semi-presidential': {
    id: 'semi-presidential', label: 'Semi-presidential republic', playerRole: 'President', canAppoint: true, canDismiss: true,
    canOverrule: true, overruleScope: 'foreign, defense and reserved executive matters',
    majorApproval: 'joint', parliamentRole: 'confirms government and votes major domestic programmes',
    specialUnitAuthorization: 'executive', canDirectCentralBank: false, judicialAppointment: 'president with legislative confirmation',
    note: 'The president shares domestic authority with the prime minister and parliament; major domestic programmes require joint approval.'
  },
  parliamentary: {
    id: 'parliamentary', label: 'Parliamentary republic', playerRole: 'Prime Minister', canAppoint: true, canDismiss: true,
    canOverrule: false, overruleScope: 'collective cabinet decisions only',
    majorApproval: 'parliament', parliamentRole: 'approves major programmes and the budget',
    specialUnitAuthorization: 'cabinet', canDirectCentralBank: false, judicialAppointment: 'independent judicial council',
    note: 'The prime minister leads the cabinet but cannot unilaterally overrule ministers or courts; major proposals face a parliamentary vote.'
  },
  'constitutional-monarchy': {
    id: 'constitutional-monarchy', label: 'Constitutional monarchy', playerRole: 'Prime Minister', canAppoint: true, canDismiss: true,
    canOverrule: false, overruleScope: 'collective cabinet decisions only',
    majorApproval: 'parliament', parliamentRole: 'approves major programmes; the monarch performs ceremonial assent',
    specialUnitAuthorization: 'cabinet', canDirectCentralBank: false, judicialAppointment: 'independent judicial council',
    note: 'Executive authority rests with the elected government; the crown acts on ministerial advice and cannot override courts or the central bank.'
  },
  'absolute-monarchy': {
    id: 'absolute-monarchy', label: 'Absolute monarchy', playerRole: 'Sovereign', canAppoint: true, canDismiss: true,
    canOverrule: true, overruleScope: 'all executive and judicial appointments subject to constitutional limits',
    majorApproval: 'executive', parliamentRole: 'advisory council only',
    specialUnitAuthorization: 'executive', canDirectCentralBank: true, judicialAppointment: 'sovereign appointment',
    note: 'The sovereign retains broad executive authority, but monetary policy is still exercised through the central bank institution.'
  },
  'single-party': {
    id: 'single-party', label: 'Single-party state', playerRole: 'Head of State',
    canAppoint: true, canDismiss: true, canOverrule: true, overruleScope: 'party-state executive',
    majorApproval: 'executive', parliamentRole: 'party-led legislature',
    specialUnitAuthorization: 'executive', canDirectCentralBank: true, judicialAppointment: 'party-state appointment',
    note: 'Ministers manage routine administration inside party-state structures; major directives are approved by the executive leadership.'
  },
  military: {
    id: 'military', label: 'Military government', playerRole: 'Head of State',
    canAppoint: true, canDismiss: true, canOverrule: true, overruleScope: 'military executive',
    majorApproval: 'executive', parliamentRole: 'suspended or advisory',
    specialUnitAuthorization: 'executive', canDirectCentralBank: true, judicialAppointment: 'executive appointment',
    note: 'The military executive directs the cabinet; civil courts and the central bank remain tracked as distinct institutions.'
  },
  other: {
    id: 'other', label: 'Hybrid / other system', playerRole: 'Head of Government', canAppoint: true, canDismiss: true,
    canOverrule: false, overruleScope: 'cabinet consensus',
    majorApproval: 'joint', parliamentRole: 'consultative approval',
    specialUnitAuthorization: 'cabinet', canDirectCentralBank: false, judicialAppointment: 'mixed appointment',
    note: 'Authority is shared between the head of government, cabinet and consultative institutions.'
  }
});

export const SYSTEM_OVERRIDES = Object.freeze({
  '840': 'presidential', '124': 'parliamentary', '484': 'presidential', '76': 'presidential',
  '32': 'presidential', '826': 'parliamentary', '250': 'semi-presidential', '276': 'parliamentary',
  '380': 'parliamentary', '724': 'parliamentary', '528': 'parliamentary', '56': 'parliamentary',
  '752': 'constitutional-monarchy', '578': 'constitutional-monarchy', '208': 'constitutional-monarchy',
  '246': 'parliamentary', '352': 'parliamentary', '372': 'parliamentary', '616': 'semi-presidential',
  '203': 'parliamentary', '703': 'parliamentary', '348': 'parliamentary', '642': 'semi-presidential',
  '100': 'parliamentary', '300': 'parliamentary', '792': 'presidential', '804': 'semi-presidential',
  '643': 'semi-presidential', '112': 'presidential', '756': 'constitutional-monarchy', '40': 'parliamentary',
  '620': 'semi-presidential', '392': 'parliamentary', '410': 'presidential', '408': 'single-party',
  '156': 'single-party', '356': 'parliamentary', '586': 'parliamentary', '764': 'parliamentary',
  '704': 'single-party', '360': 'presidential', '458': 'constitutional-monarchy', '702': 'parliamentary',
  '36': 'parliamentary', '554': 'parliamentary', '682': 'absolute-monarchy', '784': 'absolute-monarchy',
  '634': 'absolute-monarchy', '414': 'absolute-monarchy', '512': 'absolute-monarchy', '48': 'absolute-monarchy',
  '400': 'constitutional-monarchy', '422': 'parliamentary', '760': 'presidential', '368': 'parliamentary',
  '364': 'presidential', '376': 'parliamentary', '818': 'presidential', '504': 'constitutional-monarchy',
  '788': 'presidential', '12': 'presidential', '710': 'parliamentary', '566': 'presidential',
  '404': 'presidential', '231': 'parliamentary', '818': 'presidential', '760': 'presidential',
  '398': 'presidential', '860': 'presidential', '417': 'presidential', '762': 'presidential',
  '268': 'parliamentary', '51': 'parliamentary', '31': 'presidential', '498': 'parliamentary',
  '862': 'presidential', '170': 'presidential', '604': 'presidential', '152': 'presidential',
  '68': 'presidential', '600': 'presidential', '858': 'presidential', '484': 'presidential',
  '710': 'parliamentary', '504': 'constitutional-monarchy', '792': 'presidential', '196': 'presidential',
  '470': 'parliamentary', '158': 'semi-presidential', '344': 'executive-led', '446': 'executive-led'
});

export const PRODUCT_DEFS = Object.freeze([
  { id: 'crude-oil', name: 'Crude oil', category: 'energy', displayUnit: 'm bbl/yr', quantityScale: 1e6, pricePerUnit: 76, marketKey: 'crudeOil', icon: 'power' },
  { id: 'natural-gas', name: 'Natural gas', category: 'energy', displayUnit: 'bcm/yr', quantityScale: 1e9, pricePerUnit: 0.34, marketKey: 'naturalGas', icon: 'power' },
  { id: 'coal', name: 'Coal', category: 'energy', displayUnit: 'm t/yr', quantityScale: 1e6, pricePerUnit: 135, marketKey: 'coal', icon: 'industry' },
  { id: 'electricity', name: 'Electricity', category: 'energy', displayUnit: 'TWh/yr', quantityScale: 1e9, pricePerUnit: 0.11, marketKey: 'electricity', icon: 'power' },
  { id: 'agricultural-products', name: 'Agricultural products', category: 'agriculture', displayUnit: 'm t/yr', quantityScale: 1e6, pricePerUnit: 430, marketKey: 'wheat', icon: 'industry' },
  { id: 'food-products', name: 'Processed food', category: 'agriculture', displayUnit: 'm t/yr', quantityScale: 1e6, pricePerUnit: 2400, marketKey: null, icon: 'industry' },
  { id: 'metals', name: 'Metals', category: 'industry', displayUnit: 'm t/yr', quantityScale: 1e6, pricePerUnit: 1450, marketKey: 'steel', icon: 'industry' },
  { id: 'minerals', name: 'Minerals & ores', category: 'resources', displayUnit: 'm t/yr', quantityScale: 1e6, pricePerUnit: 260, marketKey: 'copper', icon: 'layers' },
  { id: 'timber', name: 'Timber & wood', category: 'resources', displayUnit: 'm m³/yr', quantityScale: 1e6, pricePerUnit: 185, marketKey: 'timber', icon: 'layers' },
  { id: 'chemicals', name: 'Chemicals & fertilizers', category: 'industry', displayUnit: 'm t/yr', quantityScale: 1e6, pricePerUnit: 880, marketKey: null, icon: 'technology' },
  { id: 'industrial-products', name: 'Industrial products', category: 'manufacturing', displayUnit: 'm units/yr', quantityScale: 1e6, pricePerUnit: 4200, marketKey: 'industrialGoods', icon: 'industry' },
  { id: 'vehicles', name: 'Vehicles', category: 'manufacturing', displayUnit: 'm vehicles/yr', quantityScale: 1e6, pricePerUnit: 29000, marketKey: null, icon: 'road' },
  { id: 'machinery', name: 'Machinery', category: 'manufacturing', displayUnit: 'm units/yr', quantityScale: 1e6, pricePerUnit: 24000, marketKey: null, icon: 'industry' },
  { id: 'electronics', name: 'Electronics', category: 'technology', displayUnit: 'm units/yr', quantityScale: 1e6, pricePerUnit: 380, marketKey: 'electronics', icon: 'technology' },
  { id: 'pharmaceuticals', name: 'Pharmaceuticals', category: 'health', displayUnit: 'm packs/yr', quantityScale: 1e6, pricePerUnit: 14, marketKey: null, icon: 'hospital' },
  { id: 'construction-materials', name: 'Construction materials', category: 'industry', displayUnit: 'm t/yr', quantityScale: 1e6, pricePerUnit: 105, marketKey: null, icon: 'infrastructure' },
  { id: 'military-equipment', name: 'Military equipment', category: 'defense', displayUnit: 'US$100m lots/yr', quantityScale: 1e8, pricePerUnit: 1, marketKey: null, icon: 'military' }
]);

export const PRODUCT_BY_ID = Object.freeze(Object.fromEntries(PRODUCT_DEFS.map((p) => [p.id, p])));

export const SCIENCE_CATEGORIES = Object.freeze([
  { id: 'ai', name: 'Artificial intelligence', icon: 'technology', effect: 'productivity' },
  { id: 'medicine', name: 'Medicine & biotech', icon: 'hospital', effect: 'health' },
  { id: 'agriculture', name: 'Agricultural science', icon: 'industry', effect: 'agriculture' },
  { id: 'energy', name: 'Energy research', icon: 'power', effect: 'energy' },
  { id: 'transportation', name: 'Transportation tech', icon: 'road', effect: 'infrastructure' },
  { id: 'telecommunications', name: 'Telecommunications', icon: 'technology', effect: 'connectivity' },
  { id: 'industrial-automation', name: 'Industrial automation', icon: 'industry', effect: 'industry' },
  { id: 'environmental-tech', name: 'Environmental technology', icon: 'layers', effect: 'environment' },
  { id: 'space', name: 'Space & satellites', icon: 'target', effect: 'dual-use' },
  { id: 'materials', name: 'Advanced materials', icon: 'layers', effect: 'industry' }
]);

export const SCIENCE_CATEGORY_BY_ID = Object.freeze(Object.fromEntries(SCIENCE_CATEGORIES.map((c) => [c.id, c])));

export const CLIMATE_AGREEMENTS = Object.freeze([
  { id: 'paris-2015', name: 'Paris Agreement', foundedYear: 2015, objective: 'Limit global warming and strengthen adaptation finance.', secretariat: 'UNFCCC', defaultPledge: 'Nationally determined contribution' },
  { id: 'montreal-1987', name: 'Montreal Protocol', foundedYear: 1987, objective: 'Phase out ozone-depleting substances.', secretariat: 'UNEP', defaultPledge: 'Controlled substance phase-out' },
  { id: 'kyoto-1997', name: 'Kyoto Protocol', foundedYear: 1997, objective: 'Binding emission targets for developed parties.', secretariat: 'UNFCCC', defaultPledge: 'Emission target' }
]);

export const CENTRAL_BANK_DEFS = Object.freeze([
  { id: 'fed', name: 'Federal Reserve System', shortName: 'Fed', currencyCode: 'USD', currencyName: 'US dollar', headquarters: 'Washington, D.C.', membersIso3: ['USA'], chair: 'Chair of the Board of Governors', structure: 'Board of Governors and 12 regional Reserve Banks', decisionBody: 'Federal Open Market Committee', policyRate: 4.5, inflationTarget: 2, independence: 85, mandate: 'Price stability and maximum employment', reservesUsd: 245e9, balanceSheetUsdBn: 7100, credibility: 88 },
  { id: 'ecb', name: 'European Central Bank', shortName: 'ECB', currencyCode: 'EUR', currencyName: 'Euro', headquarters: 'Frankfurt', membersIso3: ['AUT', 'BEL', 'HRV', 'CYP', 'EST', 'FIN', 'FRA', 'DEU', 'GRC', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'PRT', 'SVK', 'SVN', 'ESP'], chair: 'President of the ECB', structure: 'Executive Board and Governing Council of euro-area national central banks', decisionBody: 'Governing Council', policyRate: 3.0, inflationTarget: 2, independence: 90, mandate: 'Euro-area price stability', reservesUsd: 86e9, balanceSheetUsdBn: 6400, credibility: 86 },
  { id: 'boe', name: 'Bank of England', shortName: 'BoE', currencyCode: 'GBP', currencyName: 'Pound sterling', headquarters: 'London', membersIso3: ['GBR'], chair: 'Governor', structure: 'Court of Directors and Monetary Policy Committee', decisionBody: 'Monetary Policy Committee', policyRate: 4.5, inflationTarget: 2, independence: 81, mandate: 'Monetary and financial stability', reservesUsd: 120e9, balanceSheetUsdBn: 900, credibility: 82 },
  { id: 'boj', name: 'Bank of Japan', shortName: 'BoJ', currencyCode: 'JPY', currencyName: 'Japanese yen', headquarters: 'Tokyo', membersIso3: ['JPN'], chair: 'Governor', structure: 'Policy Board and head office', decisionBody: 'Monetary Policy Meeting', policyRate: 0.5, inflationTarget: 2, independence: 75, mandate: 'Price stability and financial system stability', reservesUsd: 1.25e12, balanceSheetUsdBn: 5300, credibility: 76 },
  { id: 'snb', name: 'Swiss National Bank', shortName: 'SNB', currencyCode: 'CHF', currencyName: 'Swiss franc', headquarters: 'Bern', membersIso3: ['CHE'], chair: 'Chairman of the Governing Board', structure: 'Governing Board, Bank Council and Shareholders', decisionBody: 'Governing Board', policyRate: 0.5, inflationTarget: 1.5, independence: 88, mandate: 'Price stability and financial stability', reservesUsd: 820e9, balanceSheetUsdBn: 920, credibility: 90 },
  { id: 'boc', name: 'Bank of Canada', shortName: 'BoC', currencyCode: 'CAD', currencyName: 'Canadian dollar', headquarters: 'Ottawa', membersIso3: ['CAN'], chair: 'Governor', structure: 'Board of Directors and Governing Council', decisionBody: 'Governing Council', policyRate: 3.0, inflationTarget: 2, independence: 82, mandate: 'Low, stable inflation and financial stability', reservesUsd: 90e9, balanceSheetUsdBn: 420, credibility: 84 },
  { id: 'rba', name: 'Reserve Bank of Australia', shortName: 'RBA', currencyCode: 'AUD', currencyName: 'Australian dollar', headquarters: 'Sydney', membersIso3: ['AUS'], chair: 'Governor', structure: 'Reserve Bank Board and Payments Board', decisionBody: 'Monetary Policy Board', policyRate: 4.1, inflationTarget: 2.5, independence: 82, mandate: 'Price stability, full employment and financial stability', reservesUsd: 65e9, balanceSheetUsdBn: 360, credibility: 83 },
  { id: 'rbnz', name: 'Reserve Bank of New Zealand', shortName: 'RBNZ', currencyCode: 'NZD', currencyName: 'New Zealand dollar', headquarters: 'Wellington', membersIso3: ['NZL'], chair: 'Governor', structure: 'Board and Monetary Policy Committee', decisionBody: 'Monetary Policy Committee', policyRate: 3.75, inflationTarget: 2, independence: 85, mandate: 'Price stability and employment support', reservesUsd: 22e9, balanceSheetUsdBn: 55, credibility: 83 },
  { id: 'pbc', name: "People's Bank of China", shortName: 'PBoC', currencyCode: 'CNY', currencyName: 'Renminbi yuan', headquarters: 'Beijing', membersIso3: ['CHN'], chair: 'Governor', structure: 'State Council leadership with branch network', decisionBody: 'Monetary Policy Committee', policyRate: 3.1, inflationTarget: 3, independence: 35, mandate: 'Currency stability and growth under State Council leadership', reservesUsd: 3.2e12, balanceSheetUsdBn: 6300, credibility: 68 },
  { id: 'cbr', name: 'Central Bank of Russia', shortName: 'CBR', currencyCode: 'RUB', currencyName: 'Russian ruble', headquarters: 'Moscow', membersIso3: ['RUS'], chair: 'Governor', structure: 'Board of Directors and National Financial Board', decisionBody: 'Board of Directors', policyRate: 16, inflationTarget: 4, independence: 45, mandate: 'Price stability and financial stability', reservesUsd: 620e9, balanceSheetUsdBn: 850, credibility: 52 },
  { id: 'rbi', name: 'Reserve Bank of India', shortName: 'RBI', currencyCode: 'INR', currencyName: 'Indian rupee', headquarters: 'Mumbai', membersIso3: ['IND'], chair: 'Governor', structure: 'Central Board and Monetary Policy Committee', decisionBody: 'Monetary Policy Committee', policyRate: 6.5, inflationTarget: 4, independence: 70, mandate: 'Price stability while keeping in mind the objective of growth', reservesUsd: 640e9, balanceSheetUsdBn: 750, credibility: 76 },
  { id: 'bcb', name: 'Central Bank of Brazil', shortName: 'BCB', currencyCode: 'BRL', currencyName: 'Brazilian real', headquarters: 'Brasilia', membersIso3: ['BRA'], chair: 'Governor', structure: 'Board of Directors and National Monetary Council', decisionBody: 'Monetary Policy Committee (Copom)', policyRate: 12, inflationTarget: 3, independence: 72, mandate: 'Price stability and financial stability', reservesUsd: 340e9, balanceSheetUsdBn: 480, credibility: 74 },
  { id: 'sarb', name: 'South African Reserve Bank', shortName: 'SARB', currencyCode: 'ZAR', currencyName: 'South African rand', headquarters: 'Pretoria', membersIso3: ['ZAF'], chair: 'Governor', structure: 'Board of Directors and Monetary Policy Committee', decisionBody: 'Monetary Policy Committee', policyRate: 7.75, inflationTarget: 4.5, independence: 75, mandate: 'Price stability and financial stability', reservesUsd: 62e9, balanceSheetUsdBn: 95, credibility: 76 },
  { id: 'banxico', name: 'Bank of Mexico', shortName: 'Banxico', currencyCode: 'MXN', currencyName: 'Mexican peso', headquarters: 'Mexico City', membersIso3: ['MEX'], chair: 'Governor', structure: 'Board of Governors', decisionBody: 'Governing Board', policyRate: 9.5, inflationTarget: 3, independence: 75, mandate: 'Price stability and financial system stability', reservesUsd: 215e9, balanceSheetUsdBn: 230, credibility: 77 },
  { id: 'bi', name: 'Bank Indonesia', shortName: 'BI', currencyCode: 'IDR', currencyName: 'Indonesian rupiah', headquarters: 'Jakarta', membersIso3: ['IDN'], chair: 'Governor', structure: 'Board of Governors and Monetary Policy Committee', decisionBody: 'Board of Governors', policyRate: 5.75, inflationTarget: 2.5, independence: 70, mandate: 'Rupiah stability and payment system stability', reservesUsd: 155e9, balanceSheetUsdBn: 180, credibility: 75 },
  { id: 'cbrt', name: 'Central Bank of the Republic of Türkiye', shortName: 'CBRT', currencyCode: 'TRY', currencyName: 'Turkish lira', headquarters: 'Ankara', membersIso3: ['TUR'], chair: 'Governor', structure: 'Governor and Monetary Policy Committee', decisionBody: 'Monetary Policy Committee', policyRate: 42.5, inflationTarget: 5, independence: 42, mandate: 'Price stability', reservesUsd: 165e9, balanceSheetUsdBn: 220, credibility: 48 },
  { id: 'sama', name: 'Saudi Central Bank', shortName: 'SAMA', currencyCode: 'SAR', currencyName: 'Saudi riyal', headquarters: 'Riyadh', membersIso3: ['SAU'], chair: 'Governor', structure: 'Board of Directors under the Council of Ministers', decisionBody: 'Board of Directors', policyRate: 4.5, inflationTarget: 2, independence: 55, mandate: 'Monetary stability and banking soundness', reservesUsd: 450e9, balanceSheetUsdBn: 1000, credibility: 75 },
  { id: 'bom', name: 'Bank of Korea', shortName: 'BoK', currencyCode: 'KRW', currencyName: 'South Korean won', headquarters: 'Seoul', membersIso3: ['KOR'], chair: 'Governor', structure: 'Monetary Policy Board', decisionBody: 'Monetary Policy Board', policyRate: 3.0, inflationTarget: 2, independence: 72, mandate: 'Price stability', reservesUsd: 420e9, balanceSheetUsdBn: 470, credibility: 79 },
  { id: 'bom-mx', name: 'Bank of Mauritius', shortName: 'BoM', currencyCode: 'MUR', currencyName: 'Mauritian rupee', headquarters: 'Port Louis', membersIso3: ['MUS'], chair: 'Governor', structure: 'Board of Directors and Monetary Policy Committee', decisionBody: 'Monetary Policy Committee', policyRate: 4.5, inflationTarget: 3, independence: 68, mandate: 'Price stability and financial stability', reservesUsd: 8e9, balanceSheetUsdBn: 12, credibility: 72 }
]);

export const CENTRAL_BANK_BY_ID = Object.freeze(Object.fromEntries(CENTRAL_BANK_DEFS.map((b) => [b.id, b])));
export const ISO3_TO_CENTRAL_BANK = Object.freeze(Object.fromEntries(CENTRAL_BANK_DEFS.flatMap((b) => b.membersIso3.map((iso) => [iso, b.id]))));

export const CURRENCY_BY_ISO3 = Object.freeze({
  USA: ['USD', 'US dollar'], CAN: ['CAD', 'Canadian dollar'], MEX: ['MXN', 'Mexican peso'], BRA: ['BRL', 'Brazilian real'],
  ARG: ['ARS', 'Argentine peso'], GBR: ['GBP', 'Pound sterling'], FRA: ['EUR', 'Euro'], DEU: ['EUR', 'Euro'],
  ITA: ['EUR', 'Euro'], ESP: ['EUR', 'Euro'], PRT: ['EUR', 'Euro'], NLD: ['EUR', 'Euro'], BEL: ['EUR', 'Euro'],
  LUX: ['EUR', 'Euro'], AUT: ['EUR', 'Euro'], IRL: ['EUR', 'Euro'], FIN: ['EUR', 'Euro'], EST: ['EUR', 'Euro'],
  LVA: ['EUR', 'Euro'], LTU: ['EUR', 'Euro'], SVK: ['EUR', 'Euro'], SVN: ['EUR', 'Euro'], HRV: ['EUR', 'Euro'],
  GRC: ['EUR', 'Euro'], MLT: ['EUR', 'Euro'], CYP: ['EUR', 'Euro'], CHE: ['CHF', 'Swiss franc'],
  SWE: ['SEK', 'Swedish krona'], NOR: ['NOK', 'Norwegian krone'], DNK: ['DKK', 'Danish krone'], ISL: ['ISK', 'Icelandic krona'],
  POL: ['PLN', 'Polish zloty'], CZE: ['CZK', 'Czech koruna'], HUN: ['HUF', 'Hungarian forint'], ROU: ['RON', 'Romanian leu'],
  BGR: ['BGN', 'Bulgarian lev'], SRB: ['RSD', 'Serbian dinar'], UKR: ['UAH', 'Ukrainian hryvnia'], RUS: ['RUB', 'Russian ruble'],
  TUR: ['TRY', 'Turkish lira'], CHN: ['CNY', 'Renminbi yuan'], JPN: ['JPY', 'Japanese yen'], KOR: ['KRW', 'South Korean won'],
  PRK: ['KPW', 'North Korean won'], IND: ['INR', 'Indian rupee'], PAK: ['PKR', 'Pakistani rupee'], BGD: ['BDT', 'Bangladeshi taka'],
  LKA: ['LKR', 'Sri Lankan rupee'], NPL: ['NPR', 'Nepalese rupee'], THA: ['THB', 'Thai baht'], VNM: ['VND', 'Vietnamese dong'],
  LAO: ['LAK', 'Lao kip'], KHM: ['KHR', 'Cambodian riel'], MYS: ['MYR', 'Malaysian ringgit'], SGP: ['SGD', 'Singapore dollar'],
  IDN: ['IDR', 'Indonesian rupiah'], PHL: ['PHP', 'Philippine peso'], AUS: ['AUD', 'Australian dollar'], NZL: ['NZD', 'New Zealand dollar'],
  SAU: ['SAR', 'Saudi riyal'], ARE: ['AED', 'UAE dirham'], QAT: ['QAR', 'Qatari riyal'], KWT: ['KWD', 'Kuwaiti dinar'],
  OMN: ['OMR', 'Omani rial'], BHR: ['BHD', 'Bahraini dinar'], JOR: ['JOD', 'Jordanian dinar'], LBN: ['LBP', 'Lebanese pound'],
  IRQ: ['IQD', 'Iraqi dinar'], IRN: ['IRR', 'Iranian rial'], ISR: ['ILS', 'Israeli new shekel'], EGY: ['EGP', 'Egyptian pound'],
  LBY: ['LYD', 'Libyan dinar'], TUN: ['TND', 'Tunisian dinar'], DZA: ['DZD', 'Algerian dinar'], MAR: ['MAD', 'Moroccan dirham'],
  ZAF: ['ZAR', 'South African rand'], NGA: ['NGN', 'Nigerian naira'], KEN: ['KES', 'Kenyan shilling'], GHA: ['GHS', 'Ghanaian cedi'],
  ETH: ['ETB', 'Ethiopian birr'], TZA: ['TZS', 'Tanzanian shilling'], UGA: ['UGX', 'Ugandan shilling'], RWA: ['RWF', 'Rwandan franc'],
  COD: ['CDF', 'Congolese franc'], AGO: ['AOA', 'Angolan kuna'], ZMB: ['ZMW', 'Zambian kwacha'], ZWE: ['ZWL', 'Zimbabwean dollar'],
  MOZ: ['MZN', 'Mozambican metical'], BWA: ['BWP', 'Botswana pula'], NAM: ['NAD', 'Namibian dollar'], MDG: ['MGA', 'Malagasy ariary'],
  CMR: ['XAF', 'Central African CFA franc'], SEN: ['XOF', 'West African CFA franc'], CIV: ['XOF', 'West African CFA franc'],
  MLI: ['XOF', 'West African CFA franc'], BFA: ['XOF', 'West African CFA franc'], BEN: ['XOF', 'West African CFA franc'],
  NER: ['XOF', 'West African CFA franc'], TGO: ['XOF', 'West African CFA franc'], GIN: ['GNF', 'Guinean franc'],
  COL: ['COP', 'Colombian peso'], PER: ['PEN', 'Peruvian sol'], CHL: ['CLP', 'Chilean peso'], VEN: ['VES', 'Venezuelan bolivar'],
  ECU: ['USD', 'US dollar'], BOL: ['BOB', 'Bolivian boliviano'], PRY: ['PYG', 'Paraguayan guarani'], URY: ['UYU', 'Uruguayan peso'],
  CUB: ['CUP', 'Cuban peso'], DOM: ['DOP', 'Dominican peso'], GTM: ['GTQ', 'Guatemalan quetzal'], HND: ['HNL', 'Honduran lempira'],
  CRI: ['CRC', 'Costa Rican colon'], PAN: ['PAB', 'Panamanian balboa'], JAM: ['JMD', 'Jamaican dollar'], TTO: ['TTD', 'Trinidad and Tobago dollar'],
  KAZ: ['KZT', 'Kazakhstani tenge'], UZB: ['UZS', 'Uzbekistani sum'], AZE: ['AZN', 'Azerbaijani manat'], GEO: ['GEL', 'Georgian lari'],
  ARM: ['AMD', 'Armenian dram'], BLR: ['BYN', 'Belarusian ruble'], MDA: ['MDL', 'Moldovan leu'], MNG: ['MNT', 'Mongolian tugrik'],
  AFG: ['AFN', 'Afghan afghani'], MMR: ['MMK', 'Burmese kyat'], FJI: ['FJD', 'Fijian dollar'], PNG: ['PGK', 'Papua New Guinean kina'],
  MUS: ['MUR', 'Mauritian rupee'], SYC: ['SCR', 'Seychellois rupee'], TWN: ['TWD', 'New Taiwan dollar'], HKG: ['HKD', 'Hong Kong dollar']
});

/* ------------------------------------------------------------------ */
/* Country profiles: curated anchors for major economies + deterministic
   estimation for other states. Values are coarse scenario anchors, not
   authoritative statistics.                                            */
/* ------------------------------------------------------------------ */

export const COUNTRY_PROFILES = Object.freeze({
  '840': { iso3: 'USA', region: 'North America', energyMix: { oil: 36, gas: 33, coal: 11, nuclear: 8, hydro: 3, solar: 4, wind: 4, other: 1 }, climate: 'temperate', waterStress: 34, climateRisk: 42, tourismArrivalsM: 66, tourismRevenueBn: 175, mediaFreedom: 78, judicialIndependence: 74, corruption: 31, softPower: 92, researchCapacity: 94, defenseIndustry: 95, militarySpendingShare: 3.4, universities: ['Harvard University', 'MIT', 'Stanford University', 'California Institute of Technology'], techCompanies: ['Apple', 'Microsoft', 'Alphabet', 'NVIDIA'], cultureExportsBn: 110, topProducts: { crudeOil: 1.8, naturalGas: 1.6, electricity: 4300, agricultural: 3.2, food: 1.5, metals: 0.9, chemicals: 1.1, industrial: 3.6, vehicles: 2.8, machinery: 2.4, electronics: 1.8, pharmaceuticals: 1.6, construction: 0.9, military: 3.8 } },
  '156': { iso3: 'CHN', region: 'East Asia', energyMix: { oil: 19, gas: 8, coal: 55, nuclear: 5, hydro: 7, solar: 3, wind: 3, other: 0 }, climate: 'monsoon', waterStress: 48, climateRisk: 54, tourismArrivalsM: 36, tourismRevenueBn: 55, mediaFreedom: 22, judicialIndependence: 28, corruption: 58, softPower: 66, researchCapacity: 86, defenseIndustry: 84, militarySpendingShare: 1.7, universities: ['Peking University', 'Tsinghua University', 'Fudan University'], techCompanies: ['Huawei', 'Tencent', 'Alibaba', 'BYD'], cultureExportsBn: 25, topProducts: { coal: 3.6, electricity: 9500, agricultural: 2.4, food: 1.4, metals: 4.2, minerals: 1.2, industrial: 7.6, vehicles: 3.2, machinery: 5.2, electronics: 6.4, chemicals: 2.8, construction: 5.2, military: 1.3 } },
  '643': { iso3: 'RUS', region: 'Europe & Central Asia', energyMix: { oil: 22, gas: 46, coal: 16, nuclear: 8, hydro: 6, solar: 1, wind: 1, other: 0 }, climate: 'cold', waterStress: 22, climateRisk: 38, tourismArrivalsM: 9, tourismRevenueBn: 15, mediaFreedom: 24, judicialIndependence: 25, corruption: 66, softPower: 48, researchCapacity: 68, defenseIndustry: 82, militarySpendingShare: 4.2, universities: ['Lomonosov Moscow State University', 'Saint Petersburg State University'], techCompanies: ['Yandex', 'Sber'], cultureExportsBn: 8, topProducts: { crudeOil: 4.3, naturalGas: 1.9, coal: 0.9, electricity: 1100, agricultural: 1.4, food: 1.0, metals: 2.2, minerals: 1.4, timber: 0.8, chemicals: 1.1, industrial: 1.4, machinery: 0.9, military: 3.6 } },
  '276': { iso3: 'DEU', region: 'Europe & Central Asia', energyMix: { oil: 35, gas: 24, coal: 16, nuclear: 1, hydro: 2, solar: 12, wind: 10, other: 0 }, climate: 'temperate', waterStress: 28, climateRisk: 36, tourismArrivalsM: 24, tourismRevenueBn: 53, mediaFreedom: 80, judicialIndependence: 84, corruption: 22, softPower: 82, researchCapacity: 88, defenseIndustry: 78, militarySpendingShare: 2.1, universities: ['Technical University of Munich', 'Humboldt University of Berlin', 'Heidelberg University'], techCompanies: ['SAP', 'Siemens', 'Bosch'], cultureExportsBn: 48, topProducts: { electricity: 520, agricultural: 1.1, food: 1.2, metals: 1.1, chemicals: 2.6, industrial: 3.4, vehicles: 2.9, machinery: 3.6, electronics: 1.4, pharmaceuticals: 1.2, construction: 0.8, military: 0.9 } },
  '392': { iso3: 'JPN', region: 'East Asia', energyMix: { oil: 35, gas: 22, coal: 27, nuclear: 6, hydro: 5, solar: 4, wind: 1, other: 0 }, climate: 'temperate', waterStress: 32, climateRisk: 58, tourismArrivalsM: 25, tourismRevenueBn: 38, mediaFreedom: 68, judicialIndependence: 78, corruption: 20, softPower: 78, researchCapacity: 84, defenseIndustry: 66, militarySpendingShare: 1.4, universities: ['University of Tokyo', 'Kyoto University', 'Tokyo Institute of Technology'], techCompanies: ['Sony', 'Toyota', 'Keyence', 'SoftBank'], cultureExportsBn: 62, topProducts: { electricity: 1020, agricultural: 0.6, food: 0.8, metals: 1.0, chemicals: 1.2, industrial: 2.6, vehicles: 2.6, machinery: 2.8, electronics: 2.4, pharmaceuticals: 0.8, construction: 0.8, military: 0.5 } },
  '356': { iso3: 'IND', region: 'South Asia', energyMix: { oil: 29, gas: 6, coal: 55, nuclear: 2, hydro: 4, solar: 3, wind: 1, other: 0 }, climate: 'tropical', waterStress: 67, climateRisk: 68, tourismArrivalsM: 10, tourismRevenueBn: 23, mediaFreedom: 58, judicialIndependence: 63, corruption: 48, softPower: 58, researchCapacity: 66, defenseIndustry: 52, militarySpendingShare: 2.4, universities: ['Indian Institute of Technology Bombay', 'University of Delhi', 'Indian Institute of Science'], techCompanies: ['Infosys', 'Tata Consultancy Services'], cultureExportsBn: 14, topProducts: { crudeOil: 0.5, coal: 0.8, electricity: 1900, agricultural: 3.2, food: 1.5, metals: 1.0, minerals: 0.9, timber: 0.4, chemicals: 1.1, industrial: 1.2, vehicles: 1.8, machinery: 0.9, electronics: 0.6, pharmaceuticals: 1.1, construction: 1.2, military: 0.4 } },
  '250': { iso3: 'FRA', region: 'Europe & Central Asia', energyMix: { oil: 31, gas: 16, coal: 2, nuclear: 37, hydro: 9, solar: 3, wind: 2, other: 0 }, climate: 'temperate', waterStress: 34, climateRisk: 42, tourismArrivalsM: 100, tourismRevenueBn: 68, mediaFreedom: 74, judicialIndependence: 78, corruption: 28, softPower: 86, researchCapacity: 82, defenseIndustry: 84, militarySpendingShare: 2.1, universities: ['Sorbonne University', 'École Polytechnique', 'Sciences Po'], techCompanies: ['Dassault Systèmes', 'Airbus', 'Mistral AI'], cultureExportsBn: 52, topProducts: { electricity: 460, agricultural: 1.5, food: 1.1, metals: 0.6, chemicals: 1.0, industrial: 1.4, vehicles: 2.1, machinery: 1.2, electronics: 0.7, pharmaceuticals: 0.9, construction: 0.6, military: 0.9 } },
  '826': { iso3: 'GBR', region: 'Europe & Central Asia', energyMix: { oil: 35, gas: 37, coal: 2, nuclear: 14, hydro: 2, solar: 4, wind: 6, other: 0 }, climate: 'temperate', waterStress: 25, climateRisk: 44, tourismArrivalsM: 38, tourismRevenueBn: 56, mediaFreedom: 76, judicialIndependence: 82, corruption: 29, softPower: 84, researchCapacity: 86, defenseIndustry: 82, militarySpendingShare: 2.3, universities: ['University of Oxford', 'University of Cambridge', 'Imperial College London'], techCompanies: ['Arm', 'DeepMind', 'Revolut'], cultureExportsBn: 64, topProducts: { crudeOil: 0.4, naturalGas: 0.3, electricity: 320, agricultural: 0.6, food: 0.7, metals: 0.4, chemicals: 0.7, industrial: 0.9, vehicles: 0.9, machinery: 0.8, electronics: 0.5, pharmaceuticals: 0.9, military: 0.6 } },
  '380': { iso3: 'ITA', region: 'Europe & Central Asia', energyMix: { oil: 38, gas: 42, coal: 4, nuclear: 0, hydro: 6, solar: 6, wind: 4, other: 0 }, climate: 'mediterranean', waterStress: 46, climateRisk: 52, tourismArrivalsM: 57, tourismRevenueBn: 50, mediaFreedom: 68, judicialIndependence: 62, corruption: 42, softPower: 80, researchCapacity: 74, defenseIndustry: 70, militarySpendingShare: 1.5, universities: ['Sapienza University of Rome', 'University of Bologna', 'Politecnico di Milano'], techCompanies: ['Leonardo', 'Ferrari', 'STMicroelectronics'], cultureExportsBn: 46, topProducts: { electricity: 290, agricultural: 0.8, food: 0.8, metals: 0.5, chemicals: 0.5, industrial: 1.0, vehicles: 1.1, machinery: 1.2, electronics: 0.4, pharmaceuticals: 0.5, construction: 0.5, military: 0.5 } },
  '724': { iso3: 'ESP', region: 'Europe & Central Asia', energyMix: { oil: 38, gas: 22, coal: 3, nuclear: 18, hydro: 6, solar: 9, wind: 4, other: 0 }, climate: 'mediterranean', waterStress: 58, climateRisk: 55, tourismArrivalsM: 85, tourismRevenueBn: 92, mediaFreedom: 74, judicialIndependence: 66, corruption: 35, softPower: 72, researchCapacity: 68, defenseIndustry: 60, militarySpendingShare: 1.4, universities: ['Complutense University of Madrid', 'University of Barcelona'], techCompanies: ['Indra', 'Telefónica'], cultureExportsBn: 28, topProducts: { electricity: 260, agricultural: 0.9, food: 0.9, metals: 0.4, chemicals: 0.4, industrial: 0.6, vehicles: 1.2, machinery: 0.5, electronics: 0.2, pharmaceuticals: 0.4, construction: 0.4, military: 0.3 } },
  '682': { iso3: 'SAU', region: 'Middle East & North Africa', energyMix: { oil: 62, gas: 38, coal: 0, nuclear: 0, hydro: 0, solar: 0, wind: 0, other: 0 }, climate: 'desert', waterStress: 90, climateRisk: 66, tourismArrivalsM: 16, tourismRevenueBn: 25, mediaFreedom: 24, judicialIndependence: 35, corruption: 44, softPower: 48, researchCapacity: 42, defenseIndustry: 26, militarySpendingShare: 6.2, universities: ['King Saud University', 'King Abdullah University of Science and Technology'], techCompanies: ['Aramco', 'STC'], cultureExportsBn: 5, topProducts: { crudeOil: 3.4, naturalGas: 0.12, electricity: 360, agricultural: 0.2, food: 0.2, chemicals: 0.6, metals: 0.2, construction: 0.3, military: 0.3 } },
  '784': { iso3: 'ARE', region: 'Middle East & North Africa', energyMix: { oil: 45, gas: 54, coal: 0, nuclear: 1, hydro: 0, solar: 0, wind: 0, other: 0 }, climate: 'desert', waterStress: 88, climateRisk: 60, tourismArrivalsM: 18, tourismRevenueBn: 38, mediaFreedom: 28, judicialIndependence: 40, corruption: 30, softPower: 56, researchCapacity: 40, defenseIndustry: 30, militarySpendingShare: 5.0, universities: ['United Arab Emirates University', 'Khalifa University'], techCompanies: ['Emirates', 'Mubadala', 'G42'], cultureExportsBn: 8, topProducts: { crudeOil: 1.1, naturalGas: 0.06, electricity: 150, agricultural: 0.1, food: 0.1, chemicals: 0.4, metals: 0.2, construction: 0.3, military: 0.2 } },
  '124': { iso3: 'CAN', region: 'North America', energyMix: { oil: 34, gas: 30, coal: 5, nuclear: 15, hydro: 10, solar: 2, wind: 4, other: 0 }, climate: 'cold', waterStress: 16, climateRisk: 40, tourismArrivalsM: 18, tourismRevenueBn: 28, mediaFreedom: 80, judicialIndependence: 86, corruption: 18, softPower: 76, researchCapacity: 82, defenseIndustry: 62, militarySpendingShare: 1.3, universities: ['University of Toronto', 'McGill University', 'University of British Columbia'], techCompanies: ['Shopify', 'Bombardier', 'OpenText'], cultureExportsBn: 24, topProducts: { crudeOil: 1.6, naturalGas: 0.8, electricity: 620, agricultural: 1.2, food: 0.6, metals: 0.8, minerals: 0.6, timber: 0.5, chemicals: 0.4, industrial: 0.5, vehicles: 0.9, machinery: 0.4, military: 0.2 } },
  '36': { iso3: 'AUS', region: 'East Asia & Pacific', energyMix: { oil: 32, gas: 26, coal: 30, nuclear: 0, hydro: 6, solar: 4, wind: 2, other: 0 }, climate: 'desert', waterStress: 52, climateRisk: 58, tourismArrivalsM: 8, tourismRevenueBn: 27, mediaFreedom: 73, judicialIndependence: 86, corruption: 20, softPower: 70, researchCapacity: 74, defenseIndustry: 46, militarySpendingShare: 1.9, universities: ['University of Melbourne', 'Australian National University', 'University of Sydney'], techCompanies: ['Atlassian', 'WiseTech'], cultureExportsBn: 16, topProducts: { coal: 1.8, naturalGas: 0.6, electricity: 280, agricultural: 0.7, food: 0.4, metals: 0.8, minerals: 0.9, chemicals: 0.3, industrial: 0.4, machinery: 0.2, military: 0.2 } },
  '76': { iso3: 'BRA', region: 'Latin America & Caribbean', energyMix: { oil: 34, gas: 11, coal: 4, nuclear: 2, hydro: 34, solar: 7, wind: 8, other: 0 }, climate: 'tropical', waterStress: 28, climateRisk: 56, tourismArrivalsM: 7, tourismRevenueBn: 10, mediaFreedom: 62, judicialIndependence: 58, corruption: 59, softPower: 56, researchCapacity: 55, defenseIndustry: 48, militarySpendingShare: 1.3, universities: ['University of São Paulo', 'University of Campinas'], techCompanies: ['Embraer', 'Petrobras', 'Nubank'], cultureExportsBn: 10, topProducts: { crudeOil: 0.8, naturalGas: 0.1, electricity: 720, agricultural: 1.6, food: 0.9, metals: 0.9, minerals: 0.8, timber: 0.5, chemicals: 0.5, industrial: 0.6, vehicles: 0.7, machinery: 0.3, military: 0.2 } },
  '792': { iso3: 'TUR', region: 'Europe & Central Asia', energyMix: { oil: 29, gas: 28, coal: 27, nuclear: 0, hydro: 12, solar: 2, wind: 2, other: 0 }, climate: 'mediterranean', waterStress: 54, climateRisk: 58, tourismArrivalsM: 55, tourismRevenueBn: 48, mediaFreedom: 38, judicialIndependence: 45, corruption: 60, softPower: 56, researchCapacity: 58, defenseIndustry: 66, militarySpendingShare: 1.9, universities: ['Istanbul Technical University', 'Middle East Technical University'], techCompanies: ['Baykar', 'Turkish Airlines', 'Aselsan'], cultureExportsBn: 18, topProducts: { coal: 0.2, electricity: 360, agricultural: 1.2, food: 0.7, metals: 0.6, chemicals: 0.4, industrial: 0.8, vehicles: 1.2, machinery: 0.4, electronics: 0.2, construction: 0.4, military: 0.4 } },
  '410': { iso3: 'KOR', region: 'East Asia & Pacific', energyMix: { oil: 36, gas: 24, coal: 26, nuclear: 11, hydro: 1, solar: 1, wind: 1, other: 0 }, climate: 'temperate', waterStress: 38, climateRisk: 46, tourismArrivalsM: 14, tourismRevenueBn: 24, mediaFreedom: 68, judicialIndependence: 70, corruption: 27, softPower: 72, researchCapacity: 82, defenseIndustry: 74, militarySpendingShare: 2.8, universities: ['Seoul National University', 'KAIST'], techCompanies: ['Samsung Electronics', 'SK Hynix', 'Hyundai Motor'], cultureExportsBn: 38, topProducts: { electricity: 590, agricultural: 0.2, food: 0.3, metals: 0.6, chemicals: 0.8, industrial: 1.4, vehicles: 2.0, machinery: 1.2, electronics: 2.6, pharmaceuticals: 0.3, construction: 0.4, military: 0.5 } },
  '616': { iso3: 'POL', region: 'Europe & Central Asia', energyMix: { oil: 28, gas: 17, coal: 42, nuclear: 0, hydro: 3, solar: 6, wind: 4, other: 0 }, climate: 'temperate', waterStress: 36, climateRisk: 44, tourismArrivalsM: 16, tourismRevenueBn: 18, mediaFreedom: 58, judicialIndependence: 48, corruption: 45, softPower: 46, researchCapacity: 58, defenseIndustry: 54, militarySpendingShare: 4.1, universities: ['University of Warsaw', 'Jagiellonian University'], techCompanies: ['CD Projekt', 'InPost'], cultureExportsBn: 6, topProducts: { coal: 0.2, electricity: 210, agricultural: 0.8, food: 0.5, metals: 0.4, chemicals: 0.3, industrial: 0.5, vehicles: 0.6, machinery: 0.3, military: 0.3 } },
  '752': { iso3: 'SWE', region: 'Europe & Central Asia', energyMix: { oil: 28, gas: 4, coal: 1, nuclear: 30, hydro: 27, solar: 3, wind: 7, other: 0 }, climate: 'cold', waterStress: 18, climateRisk: 34, tourismArrivalsM: 8, tourismRevenueBn: 15, mediaFreedom: 84, judicialIndependence: 88, corruption: 14, softPower: 68, researchCapacity: 78, defenseIndustry: 60, militarySpendingShare: 2.2, universities: ['Karolinska Institute', 'KTH Royal Institute of Technology', 'Uppsala University'], techCompanies: ['Ericsson', 'Spotify', 'Volvo'], cultureExportsBn: 18, topProducts: { electricity: 170, agricultural: 0.2, food: 0.2, metals: 0.5, timber: 0.5, chemicals: 0.3, industrial: 0.5, vehicles: 0.7, machinery: 0.5, electronics: 0.3, military: 0.2 } },
  '376': { iso3: 'ISR', region: 'Middle East & North Africa', energyMix: { oil: 30, gas: 68, coal: 2, nuclear: 0, hydro: 0, solar: 0, wind: 0, other: 0 }, climate: 'mediterranean', waterStress: 80, climateRisk: 52, tourismArrivalsM: 3, tourismRevenueBn: 7, mediaFreedom: 62, judicialIndependence: 68, corruption: 30, softPower: 58, researchCapacity: 86, defenseIndustry: 84, militarySpendingShare: 5.2, universities: ['Hebrew University of Jerusalem', 'Tel Aviv University', 'Technion'], techCompanies: ['Mobileye', 'Check Point', 'Teva'], cultureExportsBn: 8, topProducts: { naturalGas: 0.01, electricity: 70, agricultural: 0.1, food: 0.1, chemicals: 0.4, industrial: 0.2, chemicalsTech: 0.1, electronics: 0.4, machinery: 0.2, military: 0.5 } },
  '818': { iso3: 'EGY', region: 'Middle East & North Africa', energyMix: { oil: 34, gas: 54, coal: 2, nuclear: 0, hydro: 7, solar: 2, wind: 1, other: 0 }, climate: 'desert', waterStress: 88, climateRisk: 64, tourismArrivalsM: 14, tourismRevenueBn: 16, mediaFreedom: 24, judicialIndependence: 35, corruption: 65, softPower: 42, researchCapacity: 42, defenseIndustry: 36, militarySpendingShare: 2.2, universities: ['Cairo University', 'American University in Cairo'], techCompanies: ['Orascom', 'Fawry'], cultureExportsBn: 5, topProducts: { crudeOil: 0.6, naturalGas: 0.5, electricity: 190, agricultural: 0.9, food: 0.5, metals: 0.4, chemicals: 0.3, industrial: 0.3, vehicles: 0.1, construction: 0.2, military: 0.1 } },
  '710': { iso3: 'ZAF', region: 'Sub-Saharan Africa', energyMix: { oil: 22, gas: 3, coal: 70, nuclear: 3, hydro: 1, solar: 1, wind: 0, other: 0 }, climate: 'temperate', waterStress: 56, climateRisk: 52, tourismArrivalsM: 8, tourismRevenueBn: 10, mediaFreedom: 66, judicialIndependence: 66, corruption: 58, softPower: 44, researchCapacity: 50, defenseIndustry: 38, militarySpendingShare: 1.0, universities: ['University of Cape Town', 'University of the Witwatersrand'], techCompanies: ['Naspers', 'Sasol'], cultureExportsBn: 4, topProducts: { coal: 0.4, electricity: 210, agricultural: 0.3, food: 0.3, metals: 0.8, minerals: 0.9, chemicals: 0.2, industrial: 0.2, vehicles: 0.3, machinery: 0.1, military: 0.1 } },
  '566': { iso3: 'NGA', region: 'Sub-Saharan Africa', energyMix: { oil: 40, gas: 28, coal: 1, nuclear: 0, hydro: 28, solar: 2, wind: 0, other: 1 }, climate: 'tropical', waterStress: 48, climateRisk: 66, tourismArrivalsM: 1, tourismRevenueBn: 2, mediaFreedom: 54, judicialIndependence: 42, corruption: 76, softPower: 34, researchCapacity: 34, defenseIndustry: 20, militarySpendingShare: 0.9, universities: ['University of Lagos', 'University of Ibadan'], techCompanies: ['Flutterwave', 'MTN Nigeria'], cultureExportsBn: 6, topProducts: { crudeOil: 1.3, naturalGas: 0.05, electricity: 45, agricultural: 0.8, food: 0.4, metals: 0.1, timber: 0.1, chemicals: 0.1, industrial: 0.1, construction: 0.1 } },
  '360': { iso3: 'IDN', region: 'East Asia & Pacific', energyMix: { oil: 34, gas: 18, coal: 34, nuclear: 0, hydro: 7, solar: 1, wind: 0, other: 6 }, climate: 'tropical', waterStress: 42, climateRisk: 70, tourismArrivalsM: 12, tourismRevenueBn: 14, mediaFreedom: 56, judicialIndependence: 48, corruption: 62, softPower: 42, researchCapacity: 38, defenseIndustry: 26, militarySpendingShare: 0.8, universities: ['University of Indonesia', 'Bandung Institute of Technology'], techCompanies: ['GoTo', 'Bukalapak'], cultureExportsBn: 6, topProducts: { coal: 0.8, naturalGas: 0.06, electricity: 340, agricultural: 1.0, food: 0.5, metals: 0.4, minerals: 0.7, timber: 0.4, chemicals: 0.2, industrial: 0.3, vehicles: 0.3, construction: 0.2 } },
  '484': { iso3: 'MEX', region: 'Latin America & Caribbean', energyMix: { oil: 38, gas: 36, coal: 5, nuclear: 2, hydro: 8, solar: 5, wind: 5, other: 1 }, climate: 'tropical', waterStress: 56, climateRisk: 58, tourismArrivalsM: 42, tourismRevenueBn: 32, mediaFreedom: 52, judicialIndependence: 42, corruption: 68, softPower: 52, researchCapacity: 46, defenseIndustry: 24, militarySpendingShare: 0.6, universities: ['National Autonomous University of Mexico', 'Tecnológico de Monterrey'], techCompanies: ['America Móvil', 'Cemex', 'Mercado Libre'], cultureExportsBn: 12, topProducts: { crudeOil: 0.6, naturalGas: 0.01, electricity: 350, agricultural: 0.6, food: 0.5, metals: 0.4, minerals: 0.5, chemicals: 0.2, industrial: 0.5, vehicles: 1.2, machinery: 0.4, electronics: 0.5, construction: 0.2 } }
});

export const REGION_FALLBACK = Object.freeze({
  'Europe & Central Asia': { waterStress: 34, climateRisk: 42, energyMix: { oil: 32, gas: 26, coal: 14, nuclear: 12, hydro: 7, solar: 4, wind: 5, other: 0 }, mediaFreedom: 68, judicialIndependence: 66, corruption: 42, softPower: 50, researchCapacity: 62, defenseIndustry: 52 },
  'East Asia & Pacific': { waterStress: 42, climateRisk: 58, energyMix: { oil: 32, gas: 20, coal: 34, nuclear: 5, hydro: 6, solar: 2, wind: 1, other: 0 }, mediaFreedom: 56, judicialIndependence: 58, corruption: 45, softPower: 50, researchCapacity: 60, defenseIndustry: 55 },
  'South Asia': { waterStress: 64, climateRisk: 66, energyMix: { oil: 32, gas: 10, coal: 48, nuclear: 2, hydro: 5, solar: 2, wind: 1, other: 0 }, mediaFreedom: 54, judicialIndependence: 56, corruption: 52, softPower: 46, researchCapacity: 52, defenseIndustry: 42 },
  'Middle East & North Africa': { waterStress: 78, climateRisk: 62, energyMix: { oil: 48, gas: 42, coal: 2, nuclear: 1, hydro: 4, solar: 2, wind: 1, other: 0 }, mediaFreedom: 34, judicialIndependence: 42, corruption: 54, softPower: 40, researchCapacity: 42, defenseIndustry: 38 },
  'Sub-Saharan Africa': { waterStress: 54, climateRisk: 64, energyMix: { oil: 30, gas: 12, coal: 12, nuclear: 1, hydro: 28, solar: 10, wind: 3, other: 4 }, mediaFreedom: 58, judicialIndependence: 50, corruption: 64, softPower: 36, researchCapacity: 34, defenseIndustry: 20 },
  'Latin America & Caribbean': { waterStress: 42, climateRisk: 56, energyMix: { oil: 34, gas: 18, coal: 5, nuclear: 2, hydro: 30, solar: 5, wind: 5, other: 1 }, mediaFreedom: 64, judicialIndependence: 54, corruption: 58, softPower: 46, researchCapacity: 44, defenseIndustry: 26 },
  'North America': { waterStress: 32, climateRisk: 46, energyMix: { oil: 36, gas: 32, coal: 10, nuclear: 12, hydro: 5, solar: 2, wind: 3, other: 0 }, mediaFreedom: 74, judicialIndependence: 74, corruption: 30, softPower: 68, researchCapacity: 76, defenseIndustry: 70 }
});

export const PRODUCT_SHARE_FALLBACK = Object.freeze({
  'crude-oil': 0.012, 'natural-gas': 0.005, coal: 0.004, electricity: 0.026, 'agricultural-products': 0.055,
  'food-products': 0.035, metals: 0.018, minerals: 0.012, timber: 0.008, chemicals: 0.018,
  'industrial-products': 0.022, vehicles: 0.012, machinery: 0.014, electronics: 0.008,
  pharmaceuticals: 0.012, 'construction-materials': 0.018, 'military-equipment': 0.004
});

/* ------------------------------------------------------------------ */
/* Name pools for modeling ministerial appointments. No real living
   individuals are referenced; these are fictional scenario officials. */
/* ------------------------------------------------------------------ */

export const NAME_POOLS = Object.freeze({
  west: { first: ['Alexandra', 'Daniel', 'Helena', 'Marcus', 'Sofia', 'Thomas', 'Clara', 'Julian', 'Nadia', 'Owen', 'Elena', 'Victor'], last: ['Hale', 'Marchetti', 'Novak', 'Beaumont', 'Lindqvist', 'Keller', 'Varga', 'Moreau', 'Sandoval', 'Whitaker', 'Pereira', 'Solberg'] },
  east: { first: ['Mei', 'Haruto', 'Ji-ho', 'Ananya', 'Wei', 'Sora', 'Arjun', 'Linh', 'Dae-jung', 'Priya', 'Kenji', 'Rina'], last: ['Chen', 'Sato', 'Kim', 'Sharma', 'Wang', 'Park', 'Iyer', 'Nguyen', 'Takahashi', 'Liu', 'Choi', 'Tanaka'] },
  mena: { first: ['Omar', 'Layla', 'Karim', 'Nour', 'Tariq', 'Salma', 'Yusuf', 'Mariam', 'Hassan', 'Dana', 'Faisal', 'Rania'], last: ['Haddad', 'Mansour', 'Nasser', 'Khalil', 'Aziz', 'Farouk', 'Rahman', 'Saleh', 'Darwish', 'Amari', 'Zayed', 'Hamdan'] },
  africa: { first: ['Amara', 'Kwame', 'Zanele', 'Tendai', 'Chidi', 'Nia', 'Kofi', 'Ayanda', 'Emeka', 'Mariam', 'Thabo', 'Aisha'], last: ['Okafor', 'Mensah', 'Dlamini', 'Moyo', 'Adeyemi', 'Kamara', 'Otieno', 'Banda', 'Ndlovu', 'Diallo', 'Mwangi', 'Sesay'] },
  latam: { first: ['Mateo', 'Valentina', 'Diego', 'Camila', 'Lucas', 'Isabela', 'Andrés', 'Sofía', 'Rafael', 'Lucía', 'Tomás', 'Elena'], last: ['Vargas', 'Mendoza', 'Silva', 'Castillo', 'Rojas', 'Almeida', 'Navarro', 'Cruz', 'Herrera', 'Paredes', 'Salazar', 'Morales'] },
  slavic: { first: ['Dmitri', 'Anya', 'Ivan', 'Katya', 'Nikolai', 'Olena', 'Sergei', 'Irina', 'Pavel', 'Yulia', 'Andrei', 'Marina'], last: ['Petrov', 'Kovalenko', 'Volkov', 'Sokolova', 'Moroz', 'Bondar', 'Lebedev', 'Shevchenko', 'Orlov', 'Kravets', 'Smirnov', 'Melnyk'] }
});

export const REGION_NAME_POOL = Object.freeze({
  'Europe & Central Asia': 'west', 'North America': 'west', 'East Asia & Pacific': 'east', 'South Asia': 'east',
  'Middle East & North Africa': 'mena', 'Sub-Saharan Africa': 'africa', 'Latin America & Caribbean': 'latam'
});

/* ------------------------------------------------------------------ */
/* International organizations — seeded real organizations with
   membership expressed as ISO3 codes resolved against loaded countries.
   Membership categories distinguish full members, partners, observers.  */
/* ------------------------------------------------------------------ */

const UN_NON_MEMBERS = ['TWN', 'XKX', 'ESH', 'GRL', 'PSE', 'VAT', 'COK', 'NIU', 'ALA', 'SJM', 'ATF', 'BVT', 'IOT', 'UMI', 'PCN', 'NFK'];
const WTO_NON_MEMBERS = ['IRN', 'PRK', 'ERI', 'TKM', 'SOM', 'TLS', 'LBY', 'FSM', 'MHL'];
const IMF_NON_MEMBERS = ['PRK', 'TWN', 'XKX', 'PSE'];
const NATO_MEMBERS = ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'ESP', 'PRT', 'NLD', 'BEL', 'LUX', 'DNK', 'NOR', 'ISL', 'TUR', 'GRC', 'BGR', 'ROU', 'POL', 'CZE', 'SVK', 'HUN', 'SVN', 'HRV', 'ALB', 'MNE', 'MKD', 'FIN', 'SWE'];
const EU_MEMBERS = ['AUT', 'BEL', 'BGR', 'HRV', 'CYP', 'CZE', 'DNK', 'EST', 'FIN', 'FRA', 'DEU', 'GRC', 'HUN', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'POL', 'PRT', 'ROU', 'SVK', 'SVN', 'ESP', 'SWE'];
const AU_MEMBERS = ['DZA', 'AGO', 'BEN', 'BWA', 'BFA', 'BDI', 'CPV', 'CMR', 'CAF', 'TCD', 'COM', 'COG', 'COD', 'CIV', 'DJI', 'EGY', 'GNQ', 'ERI', 'SWZ', 'ETH', 'GAB', 'GMB', 'GHA', 'GIN', 'GNB', 'KEN', 'LSO', 'LBR', 'LBY', 'MDG', 'MWI', 'MLI', 'MRT', 'MUS', 'MAR', 'MOZ', 'NAM', 'NER', 'NGA', 'RWA', 'STP', 'SEN', 'SYC', 'SLE', 'SOM', 'ZAF', 'SSD', 'SDN', 'TZA', 'TGO', 'TUN', 'UGA', 'ZMB', 'ZWE', 'ESH'];
const ASEAN_MEMBERS = ['BRN', 'KHM', 'IDN', 'LAO', 'MYS', 'MMR', 'PHL', 'SGP', 'THA', 'VNM'];
const ASEAN_PARTNERS = ['AUS', 'CHN', 'IND', 'JPN', 'KOR', 'NZL', 'RUS', 'USA'];
const OPEC_MEMBERS = ['DZA', 'AGO', 'COG', 'GNQ', 'GAB', 'IRN', 'IRQ', 'KWT', 'LBY', 'NGA', 'SAU', 'ARE', 'VEN'];
const BRICS_MEMBERS = ['BRA', 'RUS', 'IND', 'CHN', 'ZAF', 'EGY', 'ETH', 'IRN', 'ARE'];
const BRICS_PARTNERS = ['SAU', 'ARG', 'KAZ', 'MYS', 'THA', 'VNM', 'IDN', 'NGA'];
const G20_MEMBERS = ['ARG', 'AUS', 'BRA', 'CAN', 'CHN', 'FRA', 'DEU', 'IND', 'IDN', 'ITA', 'JPN', 'KOR', 'MEX', 'RUS', 'SAU', 'ZAF', 'TUR', 'GBR', 'USA'];
const MERCOSUR_MEMBERS = ['ARG', 'BRA', 'PRY', 'URY'];
const MERCOSUR_PARTNERS = ['CHL', 'COL', 'ECU', 'PER', 'BOL', 'GUY', 'SUR'];
const SCO_MEMBERS = ['CHN', 'RUS', 'KAZ', 'KGZ', 'TJK', 'UZB', 'IND', 'PAK', 'IRN'];
const SCO_OBSERVERS = ['BLR', 'MNG'];
const GCC_MEMBERS = ['SAU', 'ARE', 'QAT', 'KWT', 'OMN', 'BHR'];
const EAEU_MEMBERS = ['RUS', 'BLR', 'KAZ', 'KGZ', 'ARM'];
const USMCA_MEMBERS = ['USA', 'CAN', 'MEX'];
const CPTPP_MEMBERS = ['JPN', 'AUS', 'CAN', 'NZL', 'SGP', 'VNM', 'MYS', 'MEX', 'PER', 'CHL', 'BRN', 'GBR'];
const EUROZONE_ISO = ['AUT', 'BEL', 'HRV', 'CYP', 'EST', 'FIN', 'FRA', 'DEU', 'GRC', 'IRL', 'ITA', 'LVA', 'LTU', 'LUX', 'MLT', 'NLD', 'PRT', 'SVK', 'SVN', 'ESP'];
const PARIS_NON_PARTIES = ['IRN', 'LBY', 'YEM', 'ERI'];

export const ORG_SEEDS = Object.freeze([
  {
    id: 'org-un', name: 'United Nations', abbreviation: 'UN', foundedMonth: '1945-10', foundedYear: 1945, headquarters: 'New York, United States',
    type: 'political', objectives: 'International peace and security, human rights, sustainable development and humanitarian coordination.',
    structure: 'General Assembly, Security Council, Economic and Social Council, Secretariat and specialised agencies.',
    membershipRequirements: 'Sovereign state; admission on recommendation of the Security Council and General Assembly vote.',
    decisionRule: 'majority', votingThreshold: 0.5, feePctGdp: 0.015, commonBudgetUsdBn: 3.4, leadership: 'Secretary-General', observerIso3: ['PSE', 'VAT'],
    memberFilter: { includeAll: true, exclude: UN_NON_MEMBERS }, partnerIso3: [], defaultOrgId: 'un', category: 'global'
  },
  {
    id: 'org-wto', name: 'World Trade Organization', abbreviation: 'WTO', foundedMonth: '1995-01', foundedYear: 1995, headquarters: 'Geneva, Switzerland',
    type: 'trade', objectives: 'Rules-based trade liberalisation, dispute settlement and market access commitments.',
    structure: 'Ministerial Conference, General Council, dispute settlement bodies and Secretariat.',
    membershipRequirements: 'Acceptance of WTO agreements and negotiated accession package.',
    decisionRule: 'consensus', votingThreshold: 0.6, feePctGdp: 0.004, commonBudgetUsdBn: 0.23, leadership: 'Director-General', observerIso3: [],
    memberFilter: { includeAll: true, exclude: WTO_NON_MEMBERS }, partnerIso3: [], defaultOrgId: 'wto', category: 'trade'
  },
  {
    id: 'org-imf', name: 'International Monetary Fund', abbreviation: 'IMF', foundedMonth: '1945-12', foundedYear: 1945, headquarters: 'Washington, D.C., United States',
    type: 'economic', objectives: 'Monetary cooperation, balance-of-payments support, financial stability surveillance and capacity development.',
    structure: 'Board of Governors, Executive Board, Managing Director and country quotas.',
    membershipRequirements: 'Quota subscription and acceptance of Articles of Agreement.',
    decisionRule: 'weighted', votingThreshold: 0.5, feePctGdp: 0.009, commonBudgetUsdBn: 1.5, leadership: 'Managing Director', observerIso3: [],
    memberFilter: { includeAll: true, exclude: IMF_NON_MEMBERS }, partnerIso3: [], defaultOrgId: 'imf', category: 'finance'
  },
  {
    id: 'org-worldbank', name: 'World Bank Group', abbreviation: 'WB', foundedMonth: '1944-07', foundedYear: 1944, headquarters: 'Washington, D.C., United States',
    type: 'development', objectives: 'Poverty reduction, shared prosperity and development finance for member countries.',
    structure: 'Board of Governors, Executive Directors, President and five institutions including IBRD and IDA.',
    membershipRequirements: 'IMF membership and subscription to World Bank capital.',
    decisionRule: 'weighted', votingThreshold: 0.5, feePctGdp: 0.004, commonBudgetUsdBn: 1.2, leadership: 'President', observerIso3: [],
    memberFilter: { includeAll: true, exclude: IMF_NON_MEMBERS }, partnerIso3: [], defaultOrgId: 'worldbank', category: 'finance'
  },
  {
    id: 'org-eu', name: 'European Union', abbreviation: 'EU', foundedMonth: '1993-11', foundedYear: 1993, headquarters: 'Brussels, Belgium',
    type: 'economic-union', objectives: 'Political and economic integration, single market, common policies and democratic cooperation among European states.',
    structure: 'European Council, Council of the EU, European Parliament, Commission and Court of Justice.',
    membershipRequirements: 'European state respecting democracy, rule of law and EU acquis; unanimous accession approval.',
    decisionRule: 'majority', votingThreshold: 0.55, feePctGdp: 0.045, commonBudgetUsdBn: 210, leadership: 'President of the European Commission', observerIso3: [], partnerIso3: ['NOR', 'CHE', 'ISL', 'LIE', 'MDA', 'UKR', 'SRB', 'MNE', 'MKD', 'ALB', 'BIH', 'GEO', 'ARM', 'TUR'],
    memberFilter: { iso3: EU_MEMBERS }, defaultOrgId: 'eu', category: 'regional', economic: true
  },
  {
    id: 'org-nato', name: 'North Atlantic Treaty Organization', abbreviation: 'NATO', foundedMonth: '1949-04', foundedYear: 1949, headquarters: 'Brussels, Belgium',
    type: 'security', objectives: 'Collective defence, crisis management and cooperative security under the North Atlantic Treaty.',
    structure: 'North Atlantic Council, Military Committee, Supreme Headquarters Allied Powers Europe and Secretary General.',
    membershipRequirements: 'Consensus invitation and commitment to democratic values and collective defence obligations.',
    decisionRule: 'consensus', votingThreshold: 0.8, feePctGdp: 0.02, commonBudgetUsdBn: 3.2, leadership: 'Secretary General', observerIso3: [],
    memberFilter: { iso3: NATO_MEMBERS }, partnerIso3: [], defaultOrgId: 'nato', category: 'security'
  },
  {
    id: 'org-au', name: 'African Union', abbreviation: 'AU', foundedMonth: '2002-07', foundedYear: 2002, headquarters: 'Addis Ababa, Ethiopia',
    type: 'political', objectives: 'Continental integration, peace and security, economic development and shared African positions.',
    structure: 'Assembly of Heads of State, Executive Council, Commission and Peace and Security Council.',
    membershipRequirements: 'African state committed to AU Constitutive Act principles.',
    decisionRule: 'majority', votingThreshold: 0.55, feePctGdp: 0.01, commonBudgetUsdBn: 0.65, leadership: 'Chairperson of the Commission', observerIso3: [], partnerIso3: ['ISR'],
    memberFilter: { iso3: AU_MEMBERS }, defaultOrgId: 'au', category: 'regional', economic: true
  },
  {
    id: 'org-asean', name: 'Association of Southeast Asian Nations', abbreviation: 'ASEAN', foundedMonth: '1967-08', foundedYear: 1967, headquarters: 'Jakarta, Indonesia',
    type: 'economic', objectives: 'Regional cooperation, economic community integration, dialogue and stability in Southeast Asia.',
    structure: 'ASEAN Summit, Coordinating Council, Sectoral Ministerial Bodies and Secretariat.',
    membershipRequirements: 'Southeast Asian state accepting the ASEAN Charter and Treaty of Amity and Cooperation.',
    decisionRule: 'consensus', votingThreshold: 0.6, feePctGdp: 0.006, commonBudgetUsdBn: 0.38, leadership: 'Secretary-General', observerIso3: ['PNG', 'TLS'], partnerIso3: ASEAN_PARTNERS,
    memberFilter: { iso3: ASEAN_MEMBERS }, defaultOrgId: 'asean', category: 'regional', economic: true
  },
  {
    id: 'org-opec', name: 'Organization of the Petroleum Exporting Countries', abbreviation: 'OPEC', foundedMonth: '1960-09', foundedYear: 1960, headquarters: 'Vienna, Austria',
    type: 'economic', objectives: 'Coordinate petroleum policies and stabilise oil markets for member producers.',
    structure: 'Conference, Board of Governors, Ministerial Monitoring Committee and Secretariat.',
    membershipRequirements: 'Substantial net oil exporter; unanimous acceptance by the Conference.',
    decisionRule: 'consensus', votingThreshold: 0.6, feePctGdp: 0.001, commonBudgetUsdBn: 0.02, leadership: 'Secretary-General', observerIso3: ['RUS', 'KAZ', 'OMN', 'MEX', 'NOR'], partnerIso3: ['RUS', 'KAZ', 'OMN', 'AZE', 'BHR', 'BRN', 'MYS', 'SDN'],
    memberFilter: { iso3: OPEC_MEMBERS }, defaultOrgId: 'opec', category: 'commodity'
  },
  {
    id: 'org-brics', name: 'BRICS', abbreviation: 'BRICS', foundedMonth: '2006-09', foundedYear: 2006, headquarters: 'Rotating presidency (no permanent secretariat)', 
    type: 'political', objectives: 'Cooperation among major emerging economies on development finance, trade, security and global governance reform.',
    structure: 'Annual leaders summit, foreign and finance ministers, New Development Bank and rotating chair.',
    membershipRequirements: 'Strategic consensus among members; invitation and acceptance.',
    decisionRule: 'consensus', votingThreshold: 0.65, feePctGdp: 0.005, commonBudgetUsdBn: 0.1, leadership: 'Rotating Chair', observerIso3: [], partnerIso3: BRICS_PARTNERS,
    memberFilter: { iso3: BRICS_MEMBERS }, defaultOrgId: 'brics', category: 'political', economic: true
  },
  {
    id: 'org-g20', name: 'Group of Twenty', abbreviation: 'G20', foundedMonth: '1999-09', foundedYear: 1999, headquarters: 'Rotating presidency (no permanent secretariat)',
    type: 'economic', objectives: 'International economic cooperation, financial stability and coordination on global challenges.',
    structure: 'Leaders summit, Sherpa track, Finance track and working groups.',
    membershipRequirements: 'Major advanced and emerging economies; permanent membership or invitation.',
    decisionRule: 'consensus', votingThreshold: 0.6, feePctGdp: 0.001, commonBudgetUsdBn: 0.04, leadership: 'Rotating Chair', observerIso3: [], partnerIso3: ['NLD', 'ESP', 'SGP', 'CHE', 'EGY', 'ETH', 'NGA', 'KEN'],
    memberFilter: { iso3: G20_MEMBERS }, defaultOrgId: 'g20', category: 'global', economic: true
  },
  {
    id: 'org-mercosur', name: 'Mercosur', abbreviation: 'MERCOSUR', foundedMonth: '1991-03', foundedYear: 1991, headquarters: 'Montevideo, Uruguay',
    type: 'economic-union', objectives: 'Customs union, free movement of goods and services and common external trade policy in South America.',
    structure: 'Common Market Council, Common Market Group, Trade Commission and Secretariat.',
    membershipRequirements: 'South American state accepting democratic and tariff commitments; consensus approval.',
    decisionRule: 'consensus', votingThreshold: 0.66, feePctGdp: 0.008, commonBudgetUsdBn: 0.09, leadership: 'President of the Common Market Council', observerIso3: [], partnerIso3: MERCOSUR_PARTNERS,
    memberFilter: { iso3: MERCOSUR_MEMBERS }, defaultOrgId: 'mercosur', category: 'regional', economic: true
  },
  {
    id: 'org-sco', name: 'Shanghai Cooperation Organisation', abbreviation: 'SCO', foundedMonth: '2001-06', foundedYear: 2001, headquarters: 'Beijing, China',
    type: 'regional-development', objectives: 'Regional security cooperation, counter-terrorism, economic connectivity and cultural exchange across Eurasia.',
    structure: 'Council of Heads of State, Council of Heads of Government, Regional Anti-Terrorist Structure and Secretariat.',
    membershipRequirements: 'Eurasian state committed to Shanghai Charter principles; consensus admission.',
    decisionRule: 'consensus', votingThreshold: 0.65, feePctGdp: 0.003, commonBudgetUsdBn: 0.05, leadership: 'Secretary-General', observerIso3: SCO_OBSERVERS, partnerIso3: ['TUR', 'SAU', 'EGY', 'QAT', 'KWT', 'ARE', 'BHR', 'MDV'],
    memberFilter: { iso3: SCO_MEMBERS }, defaultOrgId: 'sco', category: 'regional', economic: true
  },
  {
    id: 'org-gcc', name: 'Gulf Cooperation Council', abbreviation: 'GCC', foundedMonth: '1981-05', foundedYear: 1981, headquarters: 'Riyadh, Saudi Arabia',
    type: 'economic-union', objectives: 'Political, security and economic integration among Arab Gulf states; common market and customs union.',
    structure: 'Supreme Council, Ministerial Council and Secretariat General.',
    membershipRequirements: 'Arab Gulf state; unanimous Supreme Council approval.',
    decisionRule: 'consensus', votingThreshold: 0.75, feePctGdp: 0.01, commonBudgetUsdBn: 0.12, leadership: 'Secretary-General', observerIso3: [], partnerIso3: ['JOR', 'MAR', 'YEM'],
    memberFilter: { iso3: GCC_MEMBERS }, defaultOrgId: 'gcc', category: 'regional', economic: true
  },
  {
    id: 'org-eaeu', name: 'Eurasian Economic Union', abbreviation: 'EAEU', foundedMonth: '2015-01', foundedYear: 2015, headquarters: 'Moscow, Russia',
    type: 'economic-union', objectives: 'Free movement of goods, services, capital and labour; common economic policies in Eurasia.',
    structure: 'Supreme Eurasian Economic Council, Intergovernmental Council, Commission and Court.',
    membershipRequirements: 'Eurasian state accepting EAEU treaty obligations; unanimous member approval.',
    decisionRule: 'consensus', votingThreshold: 0.7, feePctGdp: 0.007, commonBudgetUsdBn: 0.07, leadership: 'Chairman of the Board of the Commission', observerIso3: ['MDA', 'UZB', 'CUB'], partnerIso3: ['TJK', 'VNM', 'SRB', 'SGP'],
    memberFilter: { iso3: EAEU_MEMBERS }, defaultOrgId: 'eaeu', category: 'regional', economic: true
  },
  {
    id: 'org-usmca', name: 'United States–Mexico–Canada Agreement', abbreviation: 'USMCA', foundedMonth: '2020-07', foundedYear: 2020, headquarters: 'No permanent secretariat (commission rotates)',
    type: 'trade', objectives: 'Deepened regional trade, rules of origin, labor and environmental provisions among North American economies.',
    structure: 'Free Trade Commission and dispute settlement panels.',
    membershipRequirements: 'North American economy accepting agreement rules; unanimous parties.',
    decisionRule: 'consensus', votingThreshold: 0.7, feePctGdp: 0.002, commonBudgetUsdBn: 0.02, leadership: 'Rotating Commission Chair', observerIso3: [], partnerIso3: [],
    memberFilter: { iso3: USMCA_MEMBERS }, defaultOrgId: 'usmca', category: 'trade', economic: true
  },
  {
    id: 'org-cptpp', name: 'Comprehensive and Progressive Agreement for Trans-Pacific Partnership', abbreviation: 'CPTPP', foundedMonth: '2018-12', foundedYear: 2018, headquarters: 'Wellington depositary (rotating commission)',
    type: 'trade', objectives: 'High-standard trade and investment liberalisation across the Asia-Pacific.',
    structure: 'Commission, committees on trade, rules of origin, labor, environment and dispute settlement.',
    membershipRequirements: 'Economy accepting CPTPP obligations; commission consensus approval.',
    decisionRule: 'consensus', votingThreshold: 0.65, feePctGdp: 0.0015, commonBudgetUsdBn: 0.015, leadership: 'Rotating Commission Chair', observerIso3: [], partnerIso3: ['USA', 'KOR', 'THA', 'IDN', 'PHL', 'COL', 'ECU', 'CRI', 'UKR'],
    memberFilter: { iso3: CPTPP_MEMBERS }, defaultOrgId: 'cptpp', category: 'trade', economic: true
  },
  {
    id: 'org-eurozone', name: 'Euro Area', abbreviation: 'EA', foundedMonth: '1999-01', foundedYear: 1999, headquarters: 'Frankfurt, Germany (ECB)',
    type: 'economic-union', objectives: 'Shared currency, monetary union and coordinated fiscal rules among euro-area member states.',
    structure: 'Eurogroup finance ministers, European Central Bank Governing Council and European Commission surveillance.',
    membershipRequirements: 'EU membership, convergence criteria and euro adoption at the appropriate legal rate.',
    decisionRule: 'weighted', votingThreshold: 0.55, feePctGdp: 0, commonBudgetUsdBn: 0, leadership: 'Eurogroup President', observerIso3: [], partnerIso3: [],
    memberFilter: { iso3: EUROZONE_ISO }, defaultOrgId: 'eurozone', category: 'monetary', economic: true, currencyUnion: true
  }
]);

export const ORG_SEED_BY_ID = Object.freeze(Object.fromEntries(ORG_SEEDS.map((o) => [o.id, o])));

export const ORG_TYPES = Object.freeze([
  { id: 'economic-union', label: 'Economic union' }, { id: 'trade', label: 'Trade agreement' },
  { id: 'regional-development', label: 'Regional development' }, { id: 'political', label: 'Political cooperation' },
  { id: 'environmental', label: 'Environmental' }, { id: 'scientific', label: 'Scientific' },
  { id: 'humanitarian', label: 'Humanitarian' }, { id: 'security', label: 'Security' }, { id: 'economic', label: 'Economic cooperation' }
]);

/* ------------------------------------------------------------------ */
/* Military inventory: publicly documented platform names with coarse
   approximate quantities for selected states, and transparent modeled
   fleets for others. No sensitive capabilities, targeting or tactics.  */
/* ------------------------------------------------------------------ */

export const MILITARY_INVENTORY_SEED = Object.freeze({
  USA: [
    { name: 'F-35A Lightning II', category: 'fighter-aircraft', quantity: 310, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 2016, unitCostUsdM: 82, maintenanceRate: 0.075, readiness: 72 },
    { name: 'F-22A Raptor', category: 'fighter-aircraft', quantity: 180, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 2005, unitCostUsdM: 150, maintenanceRate: 0.1, readiness: 58 },
    { name: 'F-15E Strike Eagle', category: 'fighter-aircraft', quantity: 215, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1989, unitCostUsdM: 70, maintenanceRate: 0.09, readiness: 66 },
    { name: 'C-17 Globemaster III', category: 'transport-aircraft', quantity: 222, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1995, unitCostUsdM: 220, maintenanceRate: 0.06, readiness: 74 },
    { name: 'AH-64E Apache', category: 'helicopters', quantity: 450, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1986, unitCostUsdM: 35, maintenanceRate: 0.08, readiness: 70 },
    { name: 'UH-60M Black Hawk', category: 'helicopters', quantity: 1200, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1979, unitCostUsdM: 21, maintenanceRate: 0.07, readiness: 72 },
    { name: 'Nimitz / Gerald R. Ford class aircraft carriers', category: 'naval-vessels', quantity: 11, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1975, unitCostUsdM: 13000, maintenanceRate: 0.08, readiness: 65 },
    { name: 'Arleigh Burke-class destroyer', category: 'naval-vessels', quantity: 73, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1991, unitCostUsdM: 1900, maintenanceRate: 0.07, readiness: 68 },
    { name: 'Virginia-class attack submarine', category: 'submarines', quantity: 23, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 2004, unitCostUsdM: 3400, maintenanceRate: 0.07, readiness: 64 },
    { name: 'M1A2 Abrams', category: 'main-battle-tanks', quantity: 2500, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1980, unitCostUsdM: 9, maintenanceRate: 0.06, readiness: 63 },
    { name: 'M2A4 Bradley', category: 'armored-vehicles', quantity: 3000, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1981, unitCostUsdM: 5, maintenanceRate: 0.06, readiness: 65 },
    { name: 'M109A7 Paladin', category: 'artillery', quantity: 500, confidence: 'confirmed-platform', quantityNote: 'approximate public fleet estimate', origin: 'domestic', acquisitionYear: 1963, unitCostUsdM: 6, maintenanceRate: 0.06, readiness: 66 },
    { name: 'Patriot PAC-3', category: 'air-defense', quantity: 60, confidence: 'confirmed-platform', quantityNote: 'approximate public battery estimate', origin: 'domestic', acquisitionYear: 1981, unitCostUsdM: 1100, maintenanceRate: 0.07, readiness: 70 },
    { name: 'M142 HIMARS', category: 'artillery', quantity: 500, confidence: 'confirmed-platform', quantityNote: 'approximate public launcher estimate', origin: 'domestic', acquisitionYear: 2010, unitCostUsdM: 5, maintenanceRate: 0.05, readiness: 73 }
  ],
  RUS: [
    { name: 'Su-35S Flanker-E', category: 'fighter-aircraft', quantity: 110, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2014, unitCostUsdM: 45, maintenanceRate: 0.09, readiness: 66 },
    { name: 'Su-34 Fullback', category: 'fighter-aircraft', quantity: 120, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2014, unitCostUsdM: 40, maintenanceRate: 0.09, readiness: 64 },
    { name: 'Il-76 transport aircraft', category: 'transport-aircraft', quantity: 110, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1974, unitCostUsdM: 50, maintenanceRate: 0.07, readiness: 58 },
    { name: 'Mi-8/17 series helicopter', category: 'helicopters', quantity: 800, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1967, unitCostUsdM: 15, maintenanceRate: 0.07, readiness: 62 },
    { name: 'Kilo-class submarine', category: 'submarines', quantity: 20, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1980, unitCostUsdM: 350, maintenanceRate: 0.07, readiness: 60 },
    { name: 'Sovremenny / Udaloy destroyers', category: 'naval-vessels', quantity: 13, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1980, unitCostUsdM: 700, maintenanceRate: 0.08, readiness: 55 },
    { name: 'T-90M Proryv', category: 'main-battle-tanks', quantity: 600, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1992, unitCostUsdM: 4.5, maintenanceRate: 0.07, readiness: 60 },
    { name: 'BMP-3', category: 'armored-vehicles', quantity: 2000, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1987, unitCostUsdM: 1.5, maintenanceRate: 0.06, readiness: 58 },
    { name: 'S-400 Triumf', category: 'air-defense', quantity: 60, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2007, unitCostUsdM: 600, maintenanceRate: 0.07, readiness: 68 },
    { name: '2S19 Msta-S self-propelled howitzer', category: 'artillery', quantity: 900, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1989, unitCostUsdM: 3, maintenanceRate: 0.06, readiness: 60 }
  ],
  CHN: [
    { name: 'J-20', category: 'fighter-aircraft', quantity: 200, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2017, unitCostUsdM: 100, maintenanceRate: 0.09, readiness: 70 },
    { name: 'J-16', category: 'fighter-aircraft', quantity: 280, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2015, unitCostUsdM: 65, maintenanceRate: 0.09, readiness: 68 },
    { name: 'Y-20', category: 'transport-aircraft', quantity: 70, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2016, unitCostUsdM: 160, maintenanceRate: 0.07, readiness: 70 },
    { name: 'Z-10 attack helicopter', category: 'helicopters', quantity: 300, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2012, unitCostUsdM: 20, maintenanceRate: 0.08, readiness: 68 },
    { name: 'Type 055 destroyer', category: 'naval-vessels', quantity: 8, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2020, unitCostUsdM: 900, maintenanceRate: 0.07, readiness: 72 },
    { name: 'Type 052D destroyer', category: 'naval-vessels', quantity: 25, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2014, unitCostUsdM: 600, maintenanceRate: 0.07, readiness: 70 },
    { name: 'Type 093 Shang-class submarine', category: 'submarines', quantity: 9, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2006, unitCostUsdM: 1500, maintenanceRate: 0.07, readiness: 66 },
    { name: 'Type 99A', category: 'main-battle-tanks', quantity: 1200, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2011, unitCostUsdM: 3, maintenanceRate: 0.06, readiness: 68 },
    { name: 'ZBD-04A', category: 'armored-vehicles', quantity: 2500, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2009, unitCostUsdM: 1.2, maintenanceRate: 0.06, readiness: 68 },
    { name: 'HQ-9', category: 'air-defense', quantity: 60, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2005, unitCostUsdM: 350, maintenanceRate: 0.07, readiness: 70 },
    { name: 'PHL-16 multiple rocket launcher', category: 'artillery', quantity: 300, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2019, unitCostUsdM: 4, maintenanceRate: 0.05, readiness: 72 }
  ],
  IND: [
    { name: 'Su-30MKI', category: 'fighter-aircraft', quantity: 260, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'Russia', acquisitionYear: 2002, unitCostUsdM: 60, maintenanceRate: 0.09, readiness: 58 },
    { name: 'Rafale', category: 'fighter-aircraft', quantity: 36, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'France', acquisitionYear: 2020, unitCostUsdM: 110, maintenanceRate: 0.08, readiness: 72 },
    { name: 'Tejas Mk1', category: 'fighter-aircraft', quantity: 40, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2016, unitCostUsdM: 45, maintenanceRate: 0.07, readiness: 64 },
    { name: 'C-17 Globemaster III', category: 'transport-aircraft', quantity: 11, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 2013, unitCostUsdM: 220, maintenanceRate: 0.06, readiness: 70 },
    { name: 'Mi-17', category: 'helicopters', quantity: 220, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'Russia', acquisitionYear: 1980, unitCostUsdM: 12, maintenanceRate: 0.07, readiness: 55 },
    { name: 'INS Vikramaditya aircraft carrier', category: 'naval-vessels', quantity: 1, confidence: 'confirmed-platform', quantityNote: 'confirmed active hull', origin: 'imported', supplier: 'Russia', acquisitionYear: 2013, unitCostUsdM: 2400, maintenanceRate: 0.08, readiness: 62 },
    { name: 'Kolkata-class destroyer', category: 'naval-vessels', quantity: 3, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2014, unitCostUsdM: 500, maintenanceRate: 0.07, readiness: 68 },
    { name: 'Scorpene-class submarine', category: 'submarines', quantity: 5, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'France / domestic assembly', acquisitionYear: 2017, unitCostUsdM: 600, maintenanceRate: 0.07, readiness: 64 },
    { name: 'T-90S Bhishma', category: 'main-battle-tanks', quantity: 1200, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'Russia / domestic assembly', acquisitionYear: 2001, unitCostUsdM: 4.2, maintenanceRate: 0.07, readiness: 62 },
    { name: 'BMP-2', category: 'armored-vehicles', quantity: 2500, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'Russia / domestic assembly', acquisitionYear: 1980, unitCostUsdM: 1.2, maintenanceRate: 0.06, readiness: 58 },
    { name: 'S-400 Triumf', category: 'air-defense', quantity: 5, confidence: 'confirmed-platform', quantityNote: 'approximate public squadron estimate', origin: 'imported', supplier: 'Russia', acquisitionYear: 2021, unitCostUsdM: 600, maintenanceRate: 0.07, readiness: 68 }
  ],
  FRA: [
    { name: 'Rafale', category: 'fighter-aircraft', quantity: 180, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2006, unitCostUsdM: 110, maintenanceRate: 0.08, readiness: 72 },
    { name: 'A400M Atlas', category: 'transport-aircraft', quantity: 24, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2013, unitCostUsdM: 150, maintenanceRate: 0.06, readiness: 68 },
    { name: 'NH90 / Tiger helicopter', category: 'helicopters', quantity: 130, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2005, unitCostUsdM: 30, maintenanceRate: 0.08, readiness: 64 },
    { name: 'Charles de Gaulle aircraft carrier', category: 'naval-vessels', quantity: 1, confidence: 'confirmed-platform', quantityNote: 'confirmed active hull', origin: 'domestic', acquisitionYear: 2001, unitCostUsdM: 4500, maintenanceRate: 0.08, readiness: 66 },
    { name: 'FREMM / Horizon frigates', category: 'naval-vessels', quantity: 12, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2012, unitCostUsdM: 800, maintenanceRate: 0.07, readiness: 70 },
    { name: 'Suffren-class submarine', category: 'submarines', quantity: 4, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2020, unitCostUsdM: 2000, maintenanceRate: 0.07, readiness: 68 },
    { name: 'Leclerc', category: 'main-battle-tanks', quantity: 200, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1992, unitCostUsdM: 10, maintenanceRate: 0.06, readiness: 62 },
    { name: 'VBCI', category: 'armored-vehicles', quantity: 600, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2008, unitCostUsdM: 4, maintenanceRate: 0.06, readiness: 68 },
    { name: 'SAMP/T air-defense system', category: 'air-defense', quantity: 10, confidence: 'confirmed-platform', quantityNote: 'approximate public battery estimate', origin: 'domestic', acquisitionYear: 2011, unitCostUsdM: 500, maintenanceRate: 0.07, readiness: 70 }
  ],
  GBR: [
    { name: 'Typhoon', category: 'fighter-aircraft', quantity: 140, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2003, unitCostUsdM: 110, maintenanceRate: 0.08, readiness: 68 },
    { name: 'F-35B Lightning II', category: 'fighter-aircraft', quantity: 40, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States / consortium', acquisitionYear: 2018, unitCostUsdM: 120, maintenanceRate: 0.08, readiness: 70 },
    { name: 'A400M Atlas', category: 'transport-aircraft', quantity: 22, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported / consortium', acquisitionYear: 2014, unitCostUsdM: 150, maintenanceRate: 0.06, readiness: 66 },
    { name: 'Wildcat / Merlin helicopter', category: 'helicopters', quantity: 100, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2000, unitCostUsdM: 25, maintenanceRate: 0.08, readiness: 62 },
    { name: 'Queen Elizabeth-class aircraft carrier', category: 'naval-vessels', quantity: 2, confidence: 'confirmed-platform', quantityNote: 'confirmed active hulls', origin: 'domestic', acquisitionYear: 2017, unitCostUsdM: 4000, maintenanceRate: 0.08, readiness: 64 },
    { name: 'Type 45 destroyer', category: 'naval-vessels', quantity: 6, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2009, unitCostUsdM: 1300, maintenanceRate: 0.07, readiness: 60 },
    { name: 'Astute-class submarine', category: 'submarines', quantity: 5, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2010, unitCostUsdM: 2000, maintenanceRate: 0.07, readiness: 64 },
    { name: 'Challenger 2', category: 'main-battle-tanks', quantity: 210, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1994, unitCostUsdM: 7, maintenanceRate: 0.06, readiness: 58 },
    { name: 'Warrior', category: 'armored-vehicles', quantity: 600, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1987, unitCostUsdM: 3, maintenanceRate: 0.06, readiness: 58 }
  ],
  DEU: [
    { name: 'Eurofighter Typhoon', category: 'fighter-aircraft', quantity: 140, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic / consortium', acquisitionYear: 2003, unitCostUsdM: 105, maintenanceRate: 0.085, readiness: 58 },
    { name: 'A400M Atlas', category: 'transport-aircraft', quantity: 40, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic / consortium', acquisitionYear: 2014, unitCostUsdM: 150, maintenanceRate: 0.06, readiness: 64 },
    { name: 'NH90 / CH-53 helicopter', category: 'helicopters', quantity: 120, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic / imported', acquisitionYear: 2006, unitCostUsdM: 28, maintenanceRate: 0.08, readiness: 54 },
    { name: 'F126 / Sachsen-class frigate', category: 'naval-vessels', quantity: 6, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2004, unitCostUsdM: 800, maintenanceRate: 0.07, readiness: 62 },
    { name: 'Type 212A submarine', category: 'submarines', quantity: 6, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2005, unitCostUsdM: 600, maintenanceRate: 0.07, readiness: 64 },
    { name: 'Leopard 2A7', category: 'main-battle-tanks', quantity: 300, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1979, unitCostUsdM: 9, maintenanceRate: 0.06, readiness: 62 },
    { name: 'Puma / Marder', category: 'armored-vehicles', quantity: 500, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1971, unitCostUsdM: 4, maintenanceRate: 0.06, readiness: 58 },
    { name: 'Patriot', category: 'air-defense', quantity: 6, confidence: 'confirmed-platform', quantityNote: 'approximate public battery estimate', origin: 'imported / consortium', acquisitionYear: 1989, unitCostUsdM: 1100, maintenanceRate: 0.07, readiness: 64 }
  ],
  JPN: [
    { name: 'F-35A/B Lightning II', category: 'fighter-aircraft', quantity: 45, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported / domestic assembly', supplier: 'United States', acquisitionYear: 2017, unitCostUsdM: 90, maintenanceRate: 0.08, readiness: 72 },
    { name: 'F-15J', category: 'fighter-aircraft', quantity: 200, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic assembly', acquisitionYear: 1981, unitCostUsdM: 70, maintenanceRate: 0.09, readiness: 60 },
    { name: 'C-2 transport aircraft', category: 'transport-aircraft', quantity: 15, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2016, unitCostUsdM: 120, maintenanceRate: 0.06, readiness: 68 },
    { name: 'Izumo-class helicopter destroyer', category: 'naval-vessels', quantity: 2, confidence: 'confirmed-platform', quantityNote: 'confirmed active hulls', origin: 'domestic', acquisitionYear: 2015, unitCostUsdM: 1400, maintenanceRate: 0.07, readiness: 66 },
    { name: 'Mogami-class frigate', category: 'naval-vessels', quantity: 8, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2022, unitCostUsdM: 450, maintenanceRate: 0.07, readiness: 70 },
    { name: 'Taigei / Soryu-class submarine', category: 'submarines', quantity: 22, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2009, unitCostUsdM: 700, maintenanceRate: 0.07, readiness: 68 },
    { name: 'Type 10', category: 'main-battle-tanks', quantity: 120, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2012, unitCostUsdM: 9, maintenanceRate: 0.06, readiness: 68 },
    { name: 'Type 03 Chu-SAM / Patriot', category: 'air-defense', quantity: 30, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic / imported', acquisitionYear: 2003, unitCostUsdM: 300, maintenanceRate: 0.07, readiness: 70 }
  ],
  KOR: [
    { name: 'F-35A Lightning II', category: 'fighter-aircraft', quantity: 40, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 2019, unitCostUsdM: 90, maintenanceRate: 0.08, readiness: 72 },
    { name: 'KF-21 Boramae', category: 'fighter-aircraft', quantity: 6, confidence: 'confirmed-platform', quantityNote: 'early production / test fleet estimate', origin: 'domestic', acquisitionYear: 2024, unitCostUsdM: 80, maintenanceRate: 0.08, readiness: 58 },
    { name: 'F-15K Slam Eagle', category: 'fighter-aircraft', quantity: 60, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 2005, unitCostUsdM: 75, maintenanceRate: 0.09, readiness: 68 },
    { name: 'K2 Black Panther', category: 'main-battle-tanks', quantity: 260, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2014, unitCostUsdM: 8.5, maintenanceRate: 0.06, readiness: 72 },
    { name: 'K9 Thunder', category: 'artillery', quantity: 1100, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 1999, unitCostUsdM: 4, maintenanceRate: 0.06, readiness: 72 },
    { name: 'Sejong the Great-class destroyer', category: 'naval-vessels', quantity: 3, confidence: 'confirmed-platform', quantityNote: 'confirmed active hulls', origin: 'domestic', acquisitionYear: 2008, unitCostUsdM: 1000, maintenanceRate: 0.07, readiness: 70 },
    { name: 'Son Won-il-class submarine', category: 'submarines', quantity: 9, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic assembly', acquisitionYear: 2007, unitCostUsdM: 400, maintenanceRate: 0.07, readiness: 68 },
    { name: 'K-SAM / Patriot', category: 'air-defense', quantity: 20, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic / imported', acquisitionYear: 2000, unitCostUsdM: 250, maintenanceRate: 0.07, readiness: 70 }
  ],
  TUR: [
    { name: 'F-16C/D Fighting Falcon', category: 'fighter-aircraft', quantity: 240, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic assembly', acquisitionYear: 1987, unitCostUsdM: 45, maintenanceRate: 0.08, readiness: 64 },
    { name: 'Bayraktar TB2 / Akinci unmanned aircraft', category: 'other-equipment', quantity: 200, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2015, unitCostUsdM: 5, maintenanceRate: 0.06, readiness: 72 },
    { name: 'T129 ATAK', category: 'helicopters', quantity: 70, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2014, unitCostUsdM: 25, maintenanceRate: 0.08, readiness: 68 },
    { name: 'MILGEM / Barbaros frigate', category: 'naval-vessels', quantity: 8, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2000, unitCostUsdM: 500, maintenanceRate: 0.07, readiness: 66 },
    { name: 'Reis-class submarine', category: 'submarines', quantity: 4, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic assembly', acquisitionYear: 2023, unitCostUsdM: 500, maintenanceRate: 0.07, readiness: 66 },
    { name: 'Altay', category: 'main-battle-tanks', quantity: 30, confidence: 'confirmed-platform', quantityNote: 'early delivery estimate', origin: 'domestic', acquisitionYear: 2025, unitCostUsdM: 10, maintenanceRate: 0.06, readiness: 60 },
    { name: 'Korkut / HİSAR air-defense', category: 'air-defense', quantity: 25, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2019, unitCostUsdM: 80, maintenanceRate: 0.07, readiness: 68 }
  ],
  ISR: [
    { name: 'F-35I Adir', category: 'fighter-aircraft', quantity: 40, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 2016, unitCostUsdM: 90, maintenanceRate: 0.08, readiness: 74 },
    { name: 'F-15I Ra\'am', category: 'fighter-aircraft', quantity: 40, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 1998, unitCostUsdM: 75, maintenanceRate: 0.09, readiness: 68 },
    { name: 'Iron Dome', category: 'air-defense', quantity: 12, confidence: 'confirmed-platform', quantityNote: 'approximate public battery estimate', origin: 'domestic', acquisitionYear: 2011, unitCostUsdM: 100, maintenanceRate: 0.08, readiness: 74 },
    { name: 'Arrow 2/3', category: 'air-defense', quantity: 5, confidence: 'confirmed-platform', quantityNote: 'approximate public battery estimate', origin: 'domestic', acquisitionYear: 2000, unitCostUsdM: 500, maintenanceRate: 0.07, readiness: 72 },
    { name: 'Merkava Mk 4', category: 'main-battle-tanks', quantity: 400, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'domestic', acquisitionYear: 2004, unitCostUsdM: 9, maintenanceRate: 0.06, readiness: 68 },
    { name: 'Dolphin-class submarine', category: 'submarines', quantity: 6, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'Germany', acquisitionYear: 1999, unitCostUsdM: 700, maintenanceRate: 0.07, readiness: 68 },
    { name: 'Sa\'ar 6 corvette', category: 'naval-vessels', quantity: 4, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'Germany', acquisitionYear: 2020, unitCostUsdM: 500, maintenanceRate: 0.07, readiness: 70 }
  ],
  SAU: [
    { name: 'F-15SA', category: 'fighter-aircraft', quantity: 150, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 1981, unitCostUsdM: 80, maintenanceRate: 0.09, readiness: 68 },
    { name: 'Eurofighter Typhoon', category: 'fighter-aircraft', quantity: 70, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United Kingdom / consortium', acquisitionYear: 2009, unitCostUsdM: 105, maintenanceRate: 0.085, readiness: 66 },
    { name: 'Patriot PAC-3', category: 'air-defense', quantity: 25, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 1990, unitCostUsdM: 1100, maintenanceRate: 0.07, readiness: 68 },
    { name: 'M1A2S Abrams', category: 'main-battle-tanks', quantity: 370, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 1990, unitCostUsdM: 9, maintenanceRate: 0.06, readiness: 60 },
    { name: 'Al Riyadh-class frigate', category: 'naval-vessels', quantity: 3, confidence: 'confirmed-platform', quantityNote: 'confirmed active hulls', origin: 'imported', supplier: 'France', acquisitionYear: 2002, unitCostUsdM: 600, maintenanceRate: 0.07, readiness: 62 }
  ],
  UKR: [
    { name: 'F-16A/B Fighting Falcon', category: 'fighter-aircraft', quantity: 20, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate; recent transfers', origin: 'imported', supplier: 'European partners', acquisitionYear: 2024, unitCostUsdM: 35, maintenanceRate: 0.09, readiness: 58 },
    { name: 'Su-27 / MiG-29 legacy fleet', category: 'fighter-aircraft', quantity: 55, confidence: 'estimated-platform', quantityNote: 'model estimate; wartime attrition uncertain', origin: 'domestic / inherited', acquisitionYear: 1991, unitCostUsdM: 25, maintenanceRate: 0.1, readiness: 42 },
    { name: 'T-64 / T-72 / T-80 tanks', category: 'main-battle-tanks', quantity: 700, confidence: 'estimated-platform', quantityNote: 'model estimate; wartime attrition uncertain', origin: 'domestic / inherited', acquisitionYear: 1980, unitCostUsdM: 2.5, maintenanceRate: 0.08, readiness: 48 },
    { name: 'Kozak / BTR series armored vehicles', category: 'armored-vehicles', quantity: 1200, confidence: 'estimated-platform', quantityNote: 'model estimate; wartime attrition uncertain', origin: 'domestic / inherited', acquisitionYear: 1990, unitCostUsdM: 1.5, maintenanceRate: 0.07, readiness: 46 },
    { name: 'Bayraktar TB2', category: 'other-equipment', quantity: 50, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'Türkiye', acquisitionYear: 2021, unitCostUsdM: 5, maintenanceRate: 0.08, readiness: 56 }
  ],
  POL: [
    { name: 'F-16C/D Fighting Falcon', category: 'fighter-aircraft', quantity: 48, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 2006, unitCostUsdM: 45, maintenanceRate: 0.08, readiness: 64 },
    { name: 'FA-50 Light Combat Aircraft', category: 'fighter-aircraft', quantity: 12, confidence: 'confirmed-platform', quantityNote: 'early delivery estimate', origin: 'imported', supplier: 'South Korea', acquisitionYear: 2023, unitCostUsdM: 35, maintenanceRate: 0.07, readiness: 64 },
    { name: 'M1A1 Abrams', category: 'main-battle-tanks', quantity: 250, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate; transfers and new orders', origin: 'imported', supplier: 'United States', acquisitionYear: 2023, unitCostUsdM: 8, maintenanceRate: 0.06, readiness: 64 },
    { name: 'K9 Thunder', category: 'artillery', quantity: 100, confidence: 'confirmed-platform', quantityNote: 'approximate public estimate', origin: 'imported / domestic assembly', supplier: 'South Korea', acquisitionYear: 2016, unitCostUsdM: 4, maintenanceRate: 0.06, readiness: 68 },
    { name: 'Patriot / Wisła', category: 'air-defense', quantity: 6, confidence: 'confirmed-platform', quantityNote: 'approximate public battery estimate', origin: 'imported', supplier: 'United States', acquisitionYear: 2022, unitCostUsdM: 1100, maintenanceRate: 0.07, readiness: 66 }
  ]
});

export const MILITARY_CATEGORIES = Object.freeze([
  { id: 'fighter-aircraft', label: 'Fighter aircraft', unitCostUsdM: 80, icon: 'military' },
  { id: 'transport-aircraft', label: 'Transport aircraft', unitCostUsdM: 120, icon: 'military' },
  { id: 'helicopters', label: 'Helicopters', unitCostUsdM: 28, icon: 'military' },
  { id: 'naval-vessels', label: 'Naval vessels', unitCostUsdM: 650, icon: 'military' },
  { id: 'submarines', label: 'Submarines', unitCostUsdM: 1200, icon: 'military' },
  { id: 'armored-vehicles', label: 'Armored vehicles', unitCostUsdM: 3.5, icon: 'military' },
  { id: 'main-battle-tanks', label: 'Main battle tanks', unitCostUsdM: 8, icon: 'military' },
  { id: 'artillery', label: 'Artillery', unitCostUsdM: 4, icon: 'military' },
  { id: 'air-defense', label: 'Air defense', unitCostUsdM: 450, icon: 'shield' },
  { id: 'military-transport', label: 'Military transport', unitCostUsdM: 3, icon: 'road' },
  { id: 'support-vehicles', label: 'Support vehicles', unitCostUsdM: 2, icon: 'road' },
  { id: 'other-equipment', label: 'Other major equipment', unitCostUsdM: 6, icon: 'military' }
]);

export const MILITARY_CATEGORY_BY_ID = Object.freeze(Object.fromEntries(MILITARY_CATEGORIES.map((c) => [c.id, c])));

export const DEFENSE_EXPORTERS = Object.freeze(['USA', 'RUS', 'CHN', 'FRA', 'DEU', 'GBR', 'ITA', 'ESP', 'KOR', 'ISR', 'TUR', 'SWE', 'IND', 'UKR', 'CZE', 'POL']);

/* Environment / social programme catalogues. Costs are shares of GDP or
   treasury amounts and effects are model impacts, labeled in the UI. */
export const ENVIRONMENT_PROGRAMS = Object.freeze([
  { id: 'reforestation', name: 'Reforestation & ecosystem restoration', costShareGdp: 0.0012, months: 24, effect: { restoration: 12, pollution: -4 }, outcome: { environment: '+restoration' }, description: 'Restores degraded land and improves long-run resilience.' },
  { id: 'water-infrastructure', name: 'Water management & irrigation resilience', costShareGdp: 0.002, months: 30, effect: { waterStress: -14, climateRisk: -5 }, outcome: { agricultureCapacity: 1.5, infrastructure: 1.2 }, description: 'Reduces water stress and agriculture losses during drought.' },
  { id: 'disaster-preparedness', name: 'Disaster prevention & early warning', costShareGdp: 0.0008, months: 12, effect: { disasterPreparedness: 16, climateRisk: -7 }, description: 'Improves warning systems and emergency readiness.' },
  { id: 'pollution-cleanup', name: 'Pollution control & cleanup', costShareGdp: 0.0015, months: 18, effect: { pollution: -16, health: 4 }, outcome: { healthCapacity: 1.2 }, description: 'Cuts air/water pollution and improves public health.' },
  { id: 'renewable-buildout', name: 'Renewable energy buildout', costShareGdp: 0.003, months: 36, effect: { renewableShare: 10, pollution: -5 }, outcome: { energyCapacity: 2.0 }, description: 'Raises renewable electricity share and reduces import exposure.' },
  { id: 'carbon-adaptation', name: 'Climate adaptation in agriculture', costShareGdp: 0.001, months: 24, effect: { climateRisk: -8, agricultureResilience: 10 }, outcome: { agricultureCapacity: 1.8 }, description: 'Drought-resistant seeds, soil and farm water adaptation.' }
]);

export const HEALTH_PROGRAMS = Object.freeze([
  { id: 'hospital-construction', name: 'Hospital construction programme', costShareGdp: 0.0028, months: 30, effect: { hospitals: 4, capacity: 8, access: 5 }, project: 'hospital', description: 'Adds regional hospital capacity through the development pipeline.' },
  { id: 'vaccination-campaign', name: 'Public health & vaccination campaign', costShareGdp: 0.0007, months: 12, effect: { access: 6, quality: 3, prevention: 6 }, description: 'Expands prevention and primary-care coverage.' },
  { id: 'medical-research', name: 'Medical research grants', costShareGdp: 0.001, months: 24, effect: { quality: 7, capacity: 3 }, outcome: { healthCapacity: 1.5, technologyCapacity: 1 }, description: 'Funds clinical research and medical innovation.' },
  { id: 'primary-care', name: 'Primary & rural health centres', costShareGdp: 0.0015, months: 24, effect: { access: 10, capacity: 5 }, description: 'Extends clinics to underserved regions.' },
  { id: 'emergency-reserve', name: 'Emergency medical reserve', costShareGdp: 0.0006, months: 12, effect: { preparedness: 14, capacity: 3 }, description: 'Stockpiles and plans for health emergencies.' }
]);

export const EDUCATION_PROGRAMS = Object.freeze([
  { id: 'school-construction', name: 'School & classroom construction', costShareGdp: 0.0022, months: 24, effect: { schools: 25, enrollment: 4, quality: 2 }, description: 'Builds schools in high-demand and rural districts.' },
  { id: 'teacher-funding', name: 'Teacher recruitment & pay programme', costShareGdp: 0.0018, months: 18, effect: { teachers: 6, quality: 7, satisfaction: 4 }, description: 'Raises teacher supply and retention.' },
  { id: 'vocational', name: 'Vocational & skills training', costShareGdp: 0.0014, months: 24, effect: { vocational: 10, workforce: 2 }, outcome: { humanCapital: 1.8 }, description: 'Aligns mid-skill training with labor demand.' },
  { id: 'scholarships', name: 'Scholarships & access expansion', costShareGdp: 0.0009, months: 24, effect: { literacy: 2, access: 8, higherEducation: 5 }, outcome: { humanCapital: 1.2 }, description: 'Broadens access to tertiary and technical education.' },
  { id: 'research-grants', name: 'University research grants', costShareGdp: 0.0011, months: 30, effect: { research: 10, quality: 4 }, outcome: { technologyCapacity: 1.6, humanCapital: 0.8 }, description: 'Links universities to national research priorities.' },
  { id: 'curriculum-reform', name: 'Curriculum & digital learning reform', costShareGdp: 0.0006, months: 18, effect: { quality: 6, digital: 8 }, description: 'Modernizes teaching content and digital access.' }
]);

export const MIGRATION_PROGRAMS = Object.freeze([
  { id: 'border-capacity', name: 'Border & screening capacity', costShareGdp: 0.0009, months: 12, effect: { borderCapacity: 16 }, description: 'Strengthens legal screening and border processing.' },
  { id: 'reception-centres', name: 'Reception & shelter capacity', costShareGdp: 0.001, months: 18, effect: { receptionCapacity: 14, humanitarian: 6 }, description: 'Expands safe reception and processing facilities.' },
  { id: 'integration-programme', name: 'Integration & language programme', costShareGdp: 0.0012, months: 24, effect: { integration: 14, workforce: 2 }, description: 'Language, credential recognition and community integration.' },
  { id: 'labor-matching', name: 'Labor mobility & skills matching', costShareGdp: 0.0007, months: 12, effect: { laborMigration: 10, workforce: 1.5 }, outcome: { humanCapital: 0.8 }, description: 'Matches immigrants and internal migrants to labor demand.' },
  { id: 'humanitarian-corridor', name: 'Humanitarian aid & safe corridors', costShareGdp: 0.001, months: 12, effect: { humanitarian: 12, reputation: 3 }, description: 'Supports displaced populations with legal pathways.' }
]);

export const TOURISM_PROGRAMS = Object.freeze([
  { id: 'promotion-campaign', name: 'International tourism promotion', costShareGdp: 0.0006, months: 12, effect: { arrivals: 8, revenue: 6 }, description: 'Markets destinations and improves reputation.' },
  { id: 'hotel-capacity', name: 'Hotel & accommodation expansion', costShareGdp: 0.0012, months: 24, effect: { hotels: 8, capacity: 8 }, description: 'Adds licensed accommodation capacity.' },
  { id: 'attractions', name: 'Cultural & heritage attractions', costShareGdp: 0.001, months: 24, effect: { attractions: 8, culture: 4 }, outcome: { infrastructure: 0.6 }, source: 'culture', description: 'Develops heritage sites, museums and visitor experiences.' },
  { id: 'airport-expansion', name: 'Airport & connectivity expansion', costShareGdp: 0.0018, months: 30, effect: { connectivity: 10 }, project: 'airport', description: 'Expands airport access through the development pipeline.' },
  { id: 'sustainable-tourism', name: 'Sustainable destination management', costShareGdp: 0.0005, months: 18, effect: { sustainability: 10, environment: 4 }, description: 'Manages visitor pressure and protects natural assets.' }
]);

export const MEDIA_PROGRAMS = Object.freeze([
  { id: 'independent-journalism', name: 'Independent journalism & local news fund', costShareGdp: 0.0004, months: 24, effect: { independence: 8, informationIntegrity: 6, trust: 3 }, description: 'Protects independent reporting and local newsrooms.' },
  { id: 'media-literacy', name: 'Media literacy & public information', costShareGdp: 0.0003, months: 18, effect: { informationIntegrity: 8, polarization: -5 }, description: 'Teaches verification skills and transparent public communication.' },
  { id: 'transparency-portal', name: 'Open government & transparency portal', costShareGdp: 0.0002, months: 12, effect: { transparency: 10, corruption: -4, trust: 4 }, description: 'Publishes budgets, contracts and asset declarations.' },
  { id: 'public-broadcaster', name: 'Public broadcaster independence charter', costShareGdp: 0.0005, months: 18, effect: { independence: 6, trust: 4, reliability: 6 }, description: 'Strengthens editorial independence and reliable public service media.' }
]);

export const MEDIA_POLICIES = Object.freeze([
  { id: 'protected', label: 'Protected expression', description: 'Constitutional speech protections, independent regulator and transparent ownership rules.', independence: 8, freedom: 8, integrity: 5, polarization: -3 },
  { id: 'plural', label: 'Plural & transparent', description: 'Standard protections with ownership disclosure and public-interest broadcasting.', independence: 3, freedom: 3, integrity: 3, polarization: -1 },
  { id: 'managed', label: 'Managed information space', description: 'Greater state guidance of broadcasters; reduces short-term criticism but weakens independence and trust.', independence: -10, freedom: -10, integrity: -6, polarization: 4 },
  { id: 'restricted', label: 'Restricted press', description: 'Licensing pressure and content restrictions; harms press freedom, information integrity and long-run institutional trust.', independence: -20, freedom: -22, integrity: -12, polarization: 8 }
]);

export const JUDICIARY_REFORMS = Object.freeze([
  { id: 'judicial-independence', name: 'Judicial independence reform', costShareGdp: 0.0005, months: 18, effect: { independence: 10, ruleOfLaw: 6, corruption: -4 }, description: 'Transparent judicial appointments and protected court budgets.' },
  { id: 'court-digitization', name: 'Court digitization & case management', costShareGdp: 0.0006, months: 18, effect: { efficiency: 12, pendingCases: -15, speed: 8 }, description: 'Cuts backlogs through electronic filing and scheduling.' },
  { id: 'anti-corruption-taskforce', name: 'Independent anti-corruption task force', costShareGdp: 0.0007, months: 24, effect: { corruption: -12, ruleOfLaw: 6, trust: 3 }, description: 'Investigates corruption across public procurement.' },
  { id: 'legal-aid', name: 'Legal aid & access to justice', costShareGdp: 0.0004, months: 18, effect: { humanRights: 6, access: 10, trust: 3 }, description: 'Expands representation for low-income citizens.' },
  { id: 'judicial-training', name: 'Judicial training & ethics programme', costShareGdp: 0.0003, months: 12, effect: { quality: 8, independence: 3, efficiency: 3 }, description: 'Professional development and ethics standards for judges.' }
]);

export const CULTURE_PROGRAMS = Object.freeze([
  { id: 'cultural-exports', name: 'Cultural export fund', costShareGdp: 0.0004, months: 18, effect: { culturalExports: 8, softPower: 5 }, description: 'Supports film, music, literature and creative industries abroad.' },
  { id: 'language-institutes', name: 'Language & cultural institutes', costShareGdp: 0.0005, months: 24, effect: { languageInfluence: 8, softPower: 5 }, description: 'Opens cultural and language centres abroad.' },
  { id: 'exchanges', name: 'International student & artist exchanges', costShareGdp: 0.0003, months: 18, effect: { exchanges: 10, softPower: 4 }, description: 'Funds scholarships, residencies and youth exchanges.' },
  { id: 'heritage', name: 'Heritage & museum restoration', costShareGdp: 0.0004, months: 24, effect: { heritage: 10, tourismAppeal: 4, softPower: 2 }, description: 'Restores heritage sites and museums.' },
  { id: 'international-events', name: 'International events & festivals', costShareGdp: 0.0008, months: 12, effect: { events: 10, tourismAppeal: 5, softPower: 5, reputation: 2 }, description: 'Hosts summits, expos, sports and cultural festivals.' }
]);

export const REGIONAL_PROGRAM_OPTIONS = Object.freeze([
  { id: 'infrastructure', label: 'Infrastructure package', projectType: 'roads', description: 'Roads, bridges and public works in the selected region.' },
  { id: 'industrial-zone', label: 'Industrial zone', projectType: 'industrial', description: 'Industrial parks, logistics and manufacturing investment.' },
  { id: 'public-services', label: 'Public services', projectType: 'hospital', description: 'Hospitals, schools and public buildings.' },
  { id: 'water', label: 'Water & utilities', projectType: 'water', description: 'Water, sanitation and utility systems.' },
  { id: 'power', label: 'Regional power', projectType: 'power', description: 'Grid and generation capacity.' },
  { id: 'telecom', label: 'Digital connectivity', projectType: 'telecom', description: 'Broadband and communications infrastructure.' },
  { id: 'development', label: 'Integrated development', projectType: 'transit', description: 'Combined connectivity and urban development package.' }
]);

export const AID_ACTIONS = Object.freeze([
  { id: 'emergency-fund', name: 'Emergency humanitarian grant', costShareGdp: 0.0006, effect: { humanitarian: 8, reputation: 2 }, description: 'Direct relief funding to the affected population.' },
  { id: 'asylum-processing', name: 'Accelerate asylum processing', costShareGdp: 0.0003, effect: { backlog: -10, integration: 3 }, description: 'Additional caseworkers and legal aid for pending claims.' },
  { id: 'temporary-protection', name: 'Temporary protection & work permits', costShareGdp: 0.0005, effect: { integration: 8, workforce: 1.5, humanitarian: 4 }, description: 'Grants lawful status and work access while claims are processed.' },
  { id: 'voluntary-return', name: 'Voluntary return & reintegration', costShareGdp: 0.0004, effect: { migrants: -6, humanitarian: 2 }, description: 'Supported return with reintegration assistance.' }
]);

export const HEALTH_EMERGENCY_TYPES = Object.freeze([
  { id: 'respiratory-outbreak', label: 'Respiratory disease outbreak', contagion: 12, mortalityRisk: 0.4, economicDrag: 0.3 },
  { id: 'waterborne-outbreak', label: 'Waterborne infection outbreak', contagion: 8, mortalityRisk: 0.35, economicDrag: 0.15 },
  { id: 'heat-health-emergency', label: 'Extreme heat health emergency', contagion: 2, mortalityRisk: 0.3, economicDrag: 0.25 },
  { id: 'health-system-collapse', label: 'Health-system capacity crisis', contagion: 1, mortalityRisk: 0.25, economicDrag: 0.2 }
]);

export const HEALTH_EMERGENCY_ACTIONS = Object.freeze([
  { id: 'emergency-funding', label: 'Emergency health funding', costShareGdp: 0.0009, effect: { severity: -3, capacity: 4, approval: 1 }, description: 'Emergency procurement, staff and hospital capacity.' },
  { id: 'public-health-measures', label: 'Public health measures', costShareGdp: 0.0004, effect: { spread: -6, severity: -1, growth: -0.1 }, description: 'Testing, tracing and targeted containment.' },
  { id: 'regional-support', label: 'Deploy regional medical support', costShareGdp: 0.0006, effect: { capacity: 6, severity: -2 }, description: 'Mobile teams and supplies to overwhelmed regions.' },
  { id: 'public-communication', label: 'Transparent public health communication', costShareGdp: 0.0002, effect: { spread: -3, trust: 2, approval: 1 }, description: 'Clear guidance through independent and public media.' }
]);

export const INVESTMENT_TYPES = Object.freeze([
  { id: 'infrastructure', label: 'Infrastructure', icon: 'road', outcome: 'infrastructure', weight: 1 },
  { id: 'industrial', label: 'Industrial', icon: 'industry', outcome: 'industry', weight: 1 },
  { id: 'energy', label: 'Energy', icon: 'power', outcome: 'energyCapacity', weight: 1.2 },
  { id: 'research', label: 'Research & innovation', icon: 'technology', outcome: 'technologyCapacity', weight: 1.1 },
  { id: 'tourism', label: 'Tourism', icon: 'flag', outcome: 'tourism', weight: 0.8 },
  { id: 'agriculture', label: 'Agriculture', icon: 'industry', outcome: 'agricultureCapacity', weight: 1 }
]);

export const INVESTMENT_TYPE_BY_ID = Object.freeze(Object.fromEntries(INVESTMENT_TYPES.map((t) => [t.id, t])));

export const TRADE_DELIVERY_SCHEDULES = Object.freeze(['monthly', 'quarterly', 'annual']);
export const TRADE_PAYMENT_TERMS = Object.freeze(['on-delivery', 'prepaid', 'letter-of-credit', 'net-30']);
