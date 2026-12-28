export interface CountryInfo {
  code: string;
  name: string;
  flag: string;
  currencyCode: string;
  currencyName: string;
  currencySymbol: string;
}

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  countries: string[];
}

export const PROFESSION_OPTIONS = [
  'Student',
  'Business Owner',
  'Employee',
  'Freelancer',
  'Investor',
  'Entrepreneur',
  'Teacher',
  'Professional',
  'Other',
] as const;

export const GENDER_OPTIONS = [
  'Male',
  'Female',
  'Other',
  'Prefer not to say',
] as const;

export const RELIGION_OPTIONS = [
  'Islam',
  'Christianity',
  'Hinduism',
  'Buddhism',
  'Sikhism',
  'Judaism',
  'Other',
  'No religion',
  'Prefer not to say',
] as const;

// Helper to convert ISO 3166-1 alpha-2 code into a Unicode regional indicator flag emoji
function codeToFlag(code: string): string {
  const upper = code.toUpperCase();
  if (upper.length !== 2) return '🌐';
  return String.fromCodePoint(
    0x1f1e6 + upper.charCodeAt(0) - 65,
    0x1f1e6 + upper.charCodeAt(1) - 65
  );
}

// All 195 commonly recognized countries (193 UN member states + Holy See + State of Palestine)
// paired with their official ISO 4217 currency code, name, and authentic currency symbol.
const RAW_COUNTRIES: Array<[string, string, string, string, string]> = [
  ['AF', 'Afghanistan', 'AFN', 'Afghan Afghani', '؋'],
  ['AL', 'Albania', 'ALL', 'Albanian Lek', 'L'],
  ['DZ', 'Algeria', 'DZD', 'Algerian Dinar', 'د.ج'],
  ['AD', 'Andorra', 'EUR', 'Euro', '€'],
  ['AO', 'Angola', 'AOA', 'Angolan Kwanza', 'Kz'],
  ['AG', 'Antigua and Barbuda', 'XCD', 'East Caribbean Dollar', 'EC$'],
  ['AR', 'Argentina', 'ARS', 'Argentine Peso', '$'],
  ['AM', 'Armenia', 'AMD', 'Armenian Dram', '֏'],
  ['AU', 'Australia', 'AUD', 'Australian Dollar', 'A$'],
  ['AT', 'Austria', 'EUR', 'Euro', '€'],
  ['AZ', 'Azerbaijan', 'AZN', 'Azerbaijani Manat', '₼'],
  ['BS', 'Bahamas', 'BSD', 'Bahamian Dollar', 'B$'],
  ['BH', 'Bahrain', 'BHD', 'Bahraini Dinar', 'BD'],
  ['BD', 'Bangladesh', 'BDT', 'Bangladeshi Taka', '৳'],
  ['BB', 'Barbados', 'BBD', 'Barbadian Dollar', 'Bds$'],
  ['BY', 'Belarus', 'BYN', 'Belarusian Ruble', 'Br'],
  ['BE', 'Belgium', 'EUR', 'Euro', '€'],
  ['BZ', 'Belize', 'BZD', 'Belize Dollar', 'BZ$'],
  ['BJ', 'Benin', 'XOF', 'West African CFA Franc', 'CFA'],
  ['BT', 'Bhutan', 'BTN', 'Bhutanese Ngultrum', 'Nu.'],
  ['BO', 'Bolivia', 'BOB', 'Bolivian Boliviano', 'Bs.'],
  ['BA', 'Bosnia and Herzegovina', 'BAM', 'Bosnia-Herzegovina Convertible Mark', 'KM'],
  ['BW', 'Botswana', 'BWP', 'Botswanan Pula', 'P'],
  ['BR', 'Brazil', 'BRL', 'Brazilian Real', 'R$'],
  ['BN', 'Brunei', 'BND', 'Brunei Dollar', 'B$'],
  ['BG', 'Bulgaria', 'BGN', 'Bulgarian Lev', 'лв'],
  ['BF', 'Burkina Faso', 'XOF', 'West African CFA Franc', 'CFA'],
  ['BI', 'Burundi', 'BIF', 'Burundian Franc', 'FBu'],
  ['CV', 'Cabo Verde', 'CVE', 'Cape Verdean Escudo', 'Esc'],
  ['KH', 'Cambodia', 'KHR', 'Cambodian Riel', '៛'],
  ['CM', 'Cameroon', 'XAF', 'Central African CFA Franc', 'FCFA'],
  ['CA', 'Canada', 'CAD', 'Canadian Dollar', 'CA$'],
  ['CF', 'Central African Republic', 'XAF', 'Central African CFA Franc', 'FCFA'],
  ['TD', 'Chad', 'XAF', 'Central African CFA Franc', 'FCFA'],
  ['CL', 'Chile', 'CLP', 'Chilean Peso', '$'],
  ['CN', 'China', 'CNY', 'Chinese Yuan', '¥'],
  ['CO', 'Colombia', 'COP', 'Colombian Peso', '$'],
  ['KM', 'Comoros', 'KMF', 'Comorian Franc', 'CF'],
  ['CG', 'Congo', 'XAF', 'Central African CFA Franc', 'FCFA'],
  ['CD', 'Congo (Democratic Republic)', 'CDF', 'Congolese Franc', 'FC'],
  ['CR', 'Costa Rica', 'CRC', 'Costa Rican Colón', '₡'],
  ['CI', "Côte d'Ivoire", 'XOF', 'West African CFA Franc', 'CFA'],
  ['HR', 'Croatia', 'EUR', 'Euro', '€'],
  ['CU', 'Cuba', 'CUP', 'Cuban Peso', '$'],
  ['CY', 'Cyprus', 'EUR', 'Euro', '€'],
  ['CZ', 'Czechia', 'CZK', 'Czech Koruna', 'Kč'],
  ['DK', 'Denmark', 'DKK', 'Danish Krone', 'kr'],
  ['DJ', 'Djibouti', 'DJF', 'Djiboutian Franc', 'Fdj'],
  ['DM', 'Dominica', 'XCD', 'East Caribbean Dollar', 'EC$'],
  ['DO', 'Dominican Republic', 'DOP', 'Dominican Peso', 'RD$'],
  ['EC', 'Ecuador', 'USD', 'US Dollar', '$'],
  ['EG', 'Egypt', 'EGP', 'Egyptian Pound', 'E£'],
  ['SV', 'El Salvador', 'USD', 'US Dollar', '$'],
  ['GQ', 'Equatorial Guinea', 'XAF', 'Central African CFA Franc', 'FCFA'],
  ['ER', 'Eritrea', 'ERN', 'Eritrean Nakfa', 'Nfk'],
  ['EE', 'Estonia', 'EUR', 'Euro', '€'],
  ['SZ', 'Eswatini', 'SZL', 'Swazi Lilangeni', 'E'],
  ['ET', 'Ethiopia', 'ETB', 'Ethiopian Birr', 'Br'],
  ['FJ', 'Fiji', 'FJD', 'Fijian Dollar', 'FJ$'],
  ['FI', 'Finland', 'EUR', 'Euro', '€'],
  ['FR', 'France', 'EUR', 'Euro', '€'],
  ['GA', 'Gabon', 'XAF', 'Central African CFA Franc', 'FCFA'],
  ['GM', 'Gambia', 'GMD', 'Gambian Dalasi', 'D'],
  ['GE', 'Georgia', 'GEL', 'Georgian Lari', '₾'],
  ['DE', 'Germany', 'EUR', 'Euro', '€'],
  ['GH', 'Ghana', 'GHS', 'Ghanaian Cedi', 'GH₵'],
  ['GR', 'Greece', 'EUR', 'Euro', '€'],
  ['GD', 'Grenada', 'XCD', 'East Caribbean Dollar', 'EC$'],
  ['GT', 'Guatemala', 'GTQ', 'Guatemalan Quetzal', 'Q'],
  ['GN', 'Guinea', 'GNF', 'Guinean Franc', 'FG'],
  ['GW', 'Guinea-Bissau', 'XOF', 'West African CFA Franc', 'CFA'],
  ['GY', 'Guyana', 'GYD', 'Guyanese Dollar', 'G$'],
  ['HT', 'Haiti', 'HTG', 'Haitian Gourde', 'G'],
  ['VA', 'Holy See', 'EUR', 'Euro', '€'],
  ['HN', 'Honduras', 'HNL', 'Honduran Lempira', 'L'],
  ['HU', 'Hungary', 'HUF', 'Hungarian Forint', 'Ft'],
  ['IS', 'Iceland', 'ISK', 'Icelandic Króna', 'kr'],
  ['IN', 'India', 'INR', 'Indian Rupee', '₹'],
  ['ID', 'Indonesia', 'IDR', 'Indonesian Rupiah', 'Rp'],
  ['IR', 'Iran', 'IRR', 'Iranian Rial', '﷼'],
  ['IQ', 'Iraq', 'IQD', 'Iraqi Dinar', 'ع.د'],
  ['IE', 'Ireland', 'EUR', 'Euro', '€'],
  ['IL', 'Israel', 'ILS', 'Israeli New Shekel', '₪'],
  ['IT', 'Italy', 'EUR', 'Euro', '€'],
  ['JM', 'Jamaica', 'JMD', 'Jamaican Dollar', 'J$'],
  ['JP', 'Japan', 'JPY', 'Japanese Yen', '¥'],
  ['JO', 'Jordan', 'JOD', 'Jordanian Dinar', 'JD'],
  ['KZ', 'Kazakhstan', 'KZT', 'Kazakhstani Tenge', '₸'],
  ['KE', 'Kenya', 'KES', 'Kenyan Shilling', 'KSh'],
  ['KI', 'Kiribati', 'AUD', 'Australian Dollar', 'A$'],
  ['KP', 'Korea (North)', 'KPW', 'North Korean Won', '₩'],
  ['KR', 'Korea (South)', 'KRW', 'South Korean Won', '₩'],
  ['KW', 'Kuwait', 'KWD', 'Kuwaiti Dinar', 'KD'],
  ['KG', 'Kyrgyzstan', 'KGS', 'Kyrgystani Som', 'с'],
  ['LA', 'Laos', 'LAK', 'Laotian Kip', '₭'],
  ['LV', 'Latvia', 'EUR', 'Euro', '€'],
  ['LB', 'Lebanon', 'LBP', 'Lebanese Pound', 'L£'],
  ['LS', 'Lesotho', 'LSL', 'Lesotho Loti', 'L'],
  ['LR', 'Liberia', 'LRD', 'Liberian Dollar', 'L$'],
  ['LY', 'Libya', 'LYD', 'Libyan Dinar', 'LD'],
  ['LI', 'Liechtenstein', 'CHF', 'Swiss Franc', 'CHF'],
  ['LT', 'Lithuania', 'EUR', 'Euro', '€'],
  ['LU', 'Luxembourg', 'EUR', 'Euro', '€'],
  ['MG', 'Madagascar', 'MGA', 'Malagasy Ariary', 'Ar'],
  ['MW', 'Malawi', 'MWK', 'Malawian Kwacha', 'MK'],
  ['MY', 'Malaysia', 'MYR', 'Malaysian Ringgit', 'RM'],
  ['MV', 'Maldives', 'MVR', 'Maldivian Rufiyaa', 'Rf'],
  ['ML', 'Mali', 'XOF', 'West African CFA Franc', 'CFA'],
  ['MT', 'Malta', 'EUR', 'Euro', '€'],
  ['MH', 'Marshall Islands', 'USD', 'US Dollar', '$'],
  ['MR', 'Mauritania', 'MRU', 'Mauritanian Ouguiya', 'UM'],
  ['MU', 'Mauritius', 'MUR', 'Mauritian Rupee', '₨'],
  ['MX', 'Mexico', 'MXN', 'Mexican Peso', 'MX$'],
  ['FM', 'Micronesia', 'USD', 'US Dollar', '$'],
  ['MD', 'Moldova', 'MDL', 'Moldovan Leu', 'L'],
  ['MC', 'Monaco', 'EUR', 'Euro', '€'],
  ['MN', 'Mongolia', 'MNT', 'Mongolian Tugrik', '₮'],
  ['ME', 'Montenegro', 'EUR', 'Euro', '€'],
  ['MA', 'Morocco', 'MAD', 'Moroccan Dirham', 'MAD'],
  ['MZ', 'Mozambique', 'MZN', 'Mozambican Metical', 'MT'],
  ['MM', 'Myanmar', 'MMK', 'Myanmar Kyat', 'K'],
  ['NA', 'Namibia', 'NAD', 'Namibian Dollar', 'N$'],
  ['NR', 'Nauru', 'AUD', 'Australian Dollar', 'A$'],
  ['NP', 'Nepal', 'NPR', 'Nepalese Rupee', 'रू'],
  ['NL', 'Netherlands', 'EUR', 'Euro', '€'],
  ['NZ', 'New Zealand', 'NZD', 'New Zealand Dollar', 'NZ$'],
  ['NI', 'Nicaragua', 'NIO', 'Nicaraguan Córdoba', 'C$'],
  ['NE', 'Niger', 'XOF', 'West African CFA Franc', 'CFA'],
  ['NG', 'Nigeria', 'NGN', 'Nigerian Naira', '₦'],
  ['MK', 'North Macedonia', 'MKD', 'Macedonian Denar', 'ден'],
  ['NO', 'Norway', 'NOK', 'Norwegian Krone', 'kr'],
  ['OM', 'Oman', 'OMR', 'Omani Rial', 'OMR'],
  ['PK', 'Pakistan', 'PKR', 'Pakistani Rupee', '₨'],
  ['PW', 'Palau', 'USD', 'US Dollar', '$'],
  ['PS', 'Palestine', 'ILS', 'Israeli New Shekel', '₪'],
  ['PA', 'Panama', 'PAB', 'Panamanian Balboa', 'B/.'],
  ['PG', 'Papua New Guinea', 'PGK', 'Papua New Guinean Kina', 'K'],
  ['PY', 'Paraguay', 'PYG', 'Paraguayan Guarani', '₲'],
  ['PE', 'Peru', 'PEN', 'Peruvian Sol', 'S/'],
  ['PH', 'Philippines', 'PHP', 'Philippine Peso', '₱'],
  ['PL', 'Poland', 'PLN', 'Polish Zloty', 'zł'],
  ['PT', 'Portugal', 'EUR', 'Euro', '€'],
  ['QA', 'Qatar', 'QAR', 'Qatari Rial', 'QR'],
  ['RO', 'Romania', 'RON', 'Romanian Leu', 'lei'],
  ['RU', 'Russia', 'RUB', 'Russian Ruble', '₽'],
  ['RW', 'Rwanda', 'RWF', 'Rwandan Franc', 'FRw'],
  ['KN', 'Saint Kitts and Nevis', 'XCD', 'East Caribbean Dollar', 'EC$'],
  ['LC', 'Saint Lucia', 'XCD', 'East Caribbean Dollar', 'EC$'],
  ['VC', 'Saint Vincent and the Grenadines', 'XCD', 'East Caribbean Dollar', 'EC$'],
  ['WS', 'Samoa', 'WST', 'Samoan Tala', 'T'],
  ['SM', 'San Marino', 'EUR', 'Euro', '€'],
  ['ST', 'Sao Tome and Principe', 'STN', 'São Tomé and Príncipe Dobra', 'Db'],
  ['SA', 'Saudi Arabia', 'SAR', 'Saudi Riyal', 'SAR'],
  ['SN', 'Senegal', 'XOF', 'West African CFA Franc', 'CFA'],
  ['RS', 'Serbia', 'RSD', 'Serbian Dinar', 'din.'],
  ['SC', 'Seychelles', 'SCR', 'Seychellois Rupee', 'SR'],
  ['SL', 'Sierra Leone', 'SLE', 'Sierra Leonean Leone', 'Le'],
  ['SG', 'Singapore', 'SGD', 'Singapore Dollar', 'S$'],
  ['SK', 'Slovakia', 'EUR', 'Euro', '€'],
  ['SI', 'Slovenia', 'EUR', 'Euro', '€'],
  ['SB', 'Solomon Islands', 'SBD', 'Solomon Islands Dollar', 'SI$'],
  ['SO', 'Somalia', 'SOS', 'Somali Shilling', 'Sh'],
  ['ZA', 'South Africa', 'ZAR', 'South African Rand', 'R'],
  ['SS', 'South Sudan', 'SSP', 'South Sudanese Pound', 'SSP'],
  ['ES', 'Spain', 'EUR', 'Euro', '€'],
  ['LK', 'Sri Lanka', 'LKR', 'Sri Lankan Rupee', 'Rs'],
  ['SD', 'Sudan', 'SDG', 'Sudanese Pound', 'SDG'],
  ['SR', 'Suriname', 'SRD', 'Surinamese Dollar', '$'],
  ['SE', 'Sweden', 'SEK', 'Swedish Krona', 'kr'],
  ['CH', 'Switzerland', 'CHF', 'Swiss Franc', 'CHF'],
  ['SY', 'Syria', 'SYP', 'Syrian Pound', 'LS'],
  ['TJ', 'Tajikistan', 'TJS', 'Tajikistani Somoni', 'SM'],
  ['TZ', 'Tanzania', 'TZS', 'Tanzanian Shilling', 'TSh'],
  ['TH', 'Thailand', 'THB', 'Thai Baht', '฿'],
  ['TL', 'Timor-Leste', 'USD', 'US Dollar', '$'],
  ['TG', 'Togo', 'XOF', 'West African CFA Franc', 'CFA'],
  ['TO', 'Tonga', 'TOP', 'Tongan Paʻanga', 'T$'],
  ['TT', 'Trinidad and Tobago', 'TTD', 'Trinidad and Tobago Dollar', 'TT$'],
  ['TN', 'Tunisia', 'TND', 'Tunisian Dinar', 'DT'],
  ['TR', 'Turkey', 'TRY', 'Turkish Lira', '₺'],
  ['TM', 'Turkmenistan', 'TMT', 'Turkmenistani Manat', 'm'],
  ['TV', 'Tuvalu', 'AUD', 'Australian Dollar', 'A$'],
  ['UG', 'Uganda', 'UGX', 'Ugandan Shilling', 'USh'],
  ['UA', 'Ukraine', 'UAH', 'Ukrainian Hryvnia', '₴'],
  ['AE', 'United Arab Emirates', 'AED', 'UAE Dirham', 'AED'],
  ['GB', 'United Kingdom', 'GBP', 'British Pound Sterling', '£'],
  ['US', 'United States', 'USD', 'US Dollar', '$'],
  ['UY', 'Uruguay', 'UYU', 'Uruguayan Peso', '$U'],
  ['UZ', 'Uzbekistan', 'UZS', 'Uzbekistani Som', 'soʻm'],
  ['VU', 'Vanuatu', 'VUV', 'Vanuatu Vatu', 'VT'],
  ['VE', 'Venezuela', 'VES', 'Venezuelan Bolívar', 'Bs.S'],
  ['VN', 'Vietnam', 'VND', 'Vietnamese Dong', '₫'],
  ['YE', 'Yemen', 'YER', 'Yemeni Rial', '﷼'],
  ['ZM', 'Zambia', 'ZMW', 'Zambian Kwacha', 'ZK'],
  ['ZW', 'Zimbabwe', 'ZWG', 'Zimbabwe Gold', 'ZiG'],
];

export const COUNTRIES: CountryInfo[] = RAW_COUNTRIES.map(
  ([code, name, currencyCode, currencyName, currencySymbol]) => ({
    code,
    name,
    flag: codeToFlag(code),
    currencyCode,
    currencyName,
    currencySymbol,
  })
);

export const CURRENCIES: CurrencyInfo[] = (() => {
  const map = new Map<string, CurrencyInfo>();
  for (const c of COUNTRIES) {
    const existing = map.get(c.currencyCode);
    if (existing) {
      existing.countries.push(c.name);
    } else {
      map.set(c.currencyCode, {
        code: c.currencyCode,
        name: c.currencyName,
        symbol: c.currencySymbol,
        countries: [c.name],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
})();

export function getCountryByCode(code: string): CountryInfo {
  return COUNTRIES.find((c) => c.code === code) || COUNTRIES.find((c) => c.code === 'US')!;
}

export function getCurrencyByCode(code: string): CurrencyInfo {
  return CURRENCIES.find((c) => c.code === code) || CURRENCIES.find((c) => c.code === 'USD')!;
}
