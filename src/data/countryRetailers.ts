export interface CountryRetailer {
  id: string;
  name: string;
  shortLabel: string;
  monogram: string;
  accentHex: string;
  domains: string[];
  homeUrl: string;
  searchUrlTemplate: string; // {query} replaced with encodeURIComponent(query)
  trustTier: 'high' | 'standard';
  categoryNote: string;
}

export interface CountryShoppingConfig {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  flag: string;
  regionTag: string;
  retailers: CountryRetailer[];
  /** Additional trusted regional domains allowed for country-scoped deal verification */
  extraAllowedDomains: string[];
  /** Domains that clearly belong to other regional storefronts and should be excluded when strict */
  excludedForeignDomains: string[];
  suggestions: string[];
}

export function getCountryFlagEmoji(countryCode: string): string {
  const code = (countryCode || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '🌍';
  return String.fromCodePoint(
    0x1f1e6 + code.charCodeAt(0) - 65,
    0x1f1e6 + code.charCodeAt(1) - 65
  );
}

const COUNTRY_CONFIGS: Record<string, CountryShoppingConfig> = {
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    currencyCode: 'GBP',
    currencySymbol: '£',
    flag: '🇬🇧',
    regionTag: 'uk',
    retailers: [
      {
        id: 'amazon-uk',
        name: 'Amazon UK',
        shortLabel: 'Amazon UK',
        monogram: 'a',
        accentHex: '#F59E0B',
        domains: ['amazon.co.uk'],
        homeUrl: 'https://www.amazon.co.uk/',
        searchUrlTemplate: 'https://www.amazon.co.uk/s?k={query}',
        trustTier: 'high',
        categoryNote: 'Marketplace & Prime',
      },
      {
        id: 'argos',
        name: 'Argos',
        shortLabel: 'Argos',
        monogram: 'Ag',
        accentHex: '#EF4444',
        domains: ['argos.co.uk'],
        homeUrl: 'https://www.argos.co.uk/',
        searchUrlTemplate: 'https://www.argos.co.uk/search/{query}/',
        trustTier: 'high',
        categoryNote: 'Click & Collect',
      },
      {
        id: 'currys',
        name: 'Currys',
        shortLabel: 'Currys',
        monogram: 'C',
        accentHex: '#6366F1',
        domains: ['currys.co.uk'],
        homeUrl: 'https://www.currys.co.uk/',
        searchUrlTemplate: 'https://www.currys.co.uk/search?q={query}',
        trustTier: 'high',
        categoryNote: 'Tech & Appliances',
      },
      {
        id: 'ebay-uk',
        name: 'eBay UK',
        shortLabel: 'eBay UK',
        monogram: 'eb',
        accentHex: '#3B82F6',
        domains: ['ebay.co.uk'],
        homeUrl: 'https://www.ebay.co.uk/',
        searchUrlTemplate: 'https://www.ebay.co.uk/sch/i.html?_nkw={query}',
        trustTier: 'high',
        categoryNote: 'New & Refurbished',
      },
    ],
    extraAllowedDomains: [
      'johnlewis.com',
      'ao.com',
      'very.co.uk',
      'apple.com/uk',
      'dell.com/en-uk',
      'samsung.com/uk',
      'sony.co.uk',
      'boots.com',
      'sportsdirect.com',
      'jdsports.co.uk',
      'tesco.com',
      'sainsburys.co.uk',
      'asda.com',
      'richersounds.com',
      'scan.co.uk',
      'overclockers.co.uk',
      'laptopsdirect.co.uk',
      'box.co.uk',
      'screwfix.com',
      'ikea.com/gb',
    ],
    excludedForeignDomains: [
      'daraz.com.bd',
      'pickaboo.com',
      'rokomari.com',
      'startech.com.bd',
      'ryans.com',
      'chaldal.com',
      'flipkart.com',
      'myntra.com',
      'croma.com',
      'ajio.com',
      'amazon.in',
      'walmart.com',
      'bestbuy.com',
      'target.com',
      'kohls.com',
      'macys.com',
      'amazon.com',
      'ebay.com',
      'amazon.ca',
      'amazon.com.au',
      'amazon.de',
      'amazon.fr',
      'amazon.ae',
      'amazon.sa',
      'daraz.pk',
      'mercadolivre.com.br',
      'trendyol.com',
    ],
    suggestions: ['iPhone 15', 'Gaming Laptop', 'Wireless Headphones', 'Dell Laptop', 'Smartwatch'],
  },
  BD: {
    countryCode: 'BD',
    countryName: 'Bangladesh',
    currencyCode: 'BDT',
    currencySymbol: '৳',
    flag: '🇧🇩',
    regionTag: 'bd',
    retailers: [
      {
        id: 'daraz-bd',
        name: 'Daraz Bangladesh',
        shortLabel: 'Daraz BD',
        monogram: 'Dz',
        accentHex: '#F97316',
        domains: ['daraz.com.bd'],
        homeUrl: 'https://www.daraz.com.bd/',
        searchUrlTemplate: 'https://www.daraz.com.bd/catalog/?q={query}',
        trustTier: 'high',
        categoryNote: 'Nationwide Mall',
      },
      {
        id: 'pickaboo',
        name: 'Pickaboo',
        shortLabel: 'Pickaboo',
        monogram: 'Pk',
        accentHex: '#0EA5E9',
        domains: ['pickaboo.com'],
        homeUrl: 'https://www.pickaboo.com/',
        searchUrlTemplate: 'https://www.pickaboo.com/search?q={query}',
        trustTier: 'high',
        categoryNote: 'Phones & Gadgets',
      },
      {
        id: 'rokomari',
        name: 'Rokomari',
        shortLabel: 'Rokomari',
        monogram: 'Rk',
        accentHex: '#10B981',
        domains: ['rokomari.com'],
        homeUrl: 'https://www.rokomari.com/',
        searchUrlTemplate: 'https://www.rokomari.com/search?term={query}',
        trustTier: 'high',
        categoryNote: 'Books & Electronics',
      },
      {
        id: 'startech-bd',
        name: 'Star Tech',
        shortLabel: 'Star Tech',
        monogram: 'ST',
        accentHex: '#EC4899',
        domains: ['startech.com.bd'],
        homeUrl: 'https://www.startech.com.bd/',
        searchUrlTemplate: 'https://www.startech.com.bd/product/search?search={query}',
        trustTier: 'high',
        categoryNote: 'Laptops & PC Gear',
      },
    ],
    extraAllowedDomains: [
      'ryans.com',
      'ryanscomputers.com',
      'techlandbd.com',
      'chaldal.com',
      'othoba.com',
      'ajkerdeal.com',
      'gadgetandgear.com',
      'applegadgetsbd.com',
      'sumashtech.com',
      'waltonplaza.com.bd',
      'transcomdigital.com',
      'bestelectronics.com.bd',
      'aarong.com',
      'shajgoj.com',
    ],
    excludedForeignDomains: [
      'argos.co.uk',
      'currys.co.uk',
      'amazon.co.uk',
      'ebay.co.uk',
      'johnlewis.com',
      'ao.com',
      'very.co.uk',
      'bestbuy.com',
      'walmart.com',
      'target.com',
      'kohls.com',
      'macys.com',
      'flipkart.com',
      'myntra.com',
      'croma.com',
      'amazon.in',
      'amazon.com',
      'amazon.ca',
      'amazon.de',
      'amazon.fr',
      'amazon.com.au',
      'daraz.pk',
      'mercadolivre.com.br',
      'trendyol.com',
    ],
    suggestions: ['Samsung Phone', 'Dell Laptop', 'Wireless Earbuds', 'Gaming Laptop', 'Power Bank'],
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    currencyCode: 'USD',
    currencySymbol: '$',
    flag: '🇺🇸',
    regionTag: 'us',
    retailers: [
      {
        id: 'amazon-us',
        name: 'Amazon USA',
        shortLabel: 'Amazon US',
        monogram: 'a',
        accentHex: '#F59E0B',
        domains: ['amazon.com'],
        homeUrl: 'https://www.amazon.com/',
        searchUrlTemplate: 'https://www.amazon.com/s?k={query}',
        trustTier: 'high',
        categoryNote: 'Prime & Marketplace',
      },
      {
        id: 'walmart',
        name: 'Walmart',
        shortLabel: 'Walmart',
        monogram: 'W',
        accentHex: '#3B82F6',
        domains: ['walmart.com'],
        homeUrl: 'https://www.walmart.com/',
        searchUrlTemplate: 'https://www.walmart.com/search?q={query}',
        trustTier: 'high',
        categoryNote: 'Everyday Rollbacks',
      },
      {
        id: 'bestbuy',
        name: 'Best Buy',
        shortLabel: 'Best Buy',
        monogram: 'BB',
        accentHex: '#EAB308',
        domains: ['bestbuy.com'],
        homeUrl: 'https://www.bestbuy.com/',
        searchUrlTemplate: 'https://www.bestbuy.com/site/searchpage.jsp?st={query}',
        trustTier: 'high',
        categoryNote: 'Electronics & Tech',
      },
      {
        id: 'ebay-us',
        name: 'eBay USA',
        shortLabel: 'eBay US',
        monogram: 'eb',
        accentHex: '#EF4444',
        domains: ['ebay.com'],
        homeUrl: 'https://www.ebay.com/',
        searchUrlTemplate: 'https://www.ebay.com/sch/i.html?_nkw={query}',
        trustTier: 'high',
        categoryNote: 'New & Refurbished',
      },
    ],
    extraAllowedDomains: [
      'target.com',
      'costco.com',
      'newegg.com',
      'bhphotovideo.com',
      'adorama.com',
      'homedepot.com',
      'lowes.com',
      'apple.com',
      'dell.com',
      'hp.com',
      'lenovo.com',
      'samsung.com',
      'sony.com',
      'macys.com',
      'kohls.com',
      'nordstrom.com',
      'rei.com',
      'zappos.com',
      'nike.com',
      'adidas.com',
      'microcenter.com',
    ],
    excludedForeignDomains: [
      'daraz.com.bd',
      'pickaboo.com',
      'rokomari.com',
      'startech.com.bd',
      'ryans.com',
      'flipkart.com',
      'myntra.com',
      'croma.com',
      'amazon.in',
      'amazon.co.uk',
      'argos.co.uk',
      'currys.co.uk',
      'ebay.co.uk',
      'johnlewis.com',
      'amazon.ca',
      'amazon.de',
      'amazon.fr',
      'amazon.com.au',
      'daraz.pk',
      'mercadolivre.com.br',
      'trendyol.com',
    ],
    suggestions: ['iPhone 15', 'Gaming Laptop', 'Wireless Headphones', 'Sony Earbuds', '4K Monitor'],
  },
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    currencyCode: 'INR',
    currencySymbol: '₹',
    flag: '🇮🇳',
    regionTag: 'in',
    retailers: [
      {
        id: 'amazon-in',
        name: 'Amazon India',
        shortLabel: 'Amazon IN',
        monogram: 'a',
        accentHex: '#F59E0B',
        domains: ['amazon.in'],
        homeUrl: 'https://www.amazon.in/',
        searchUrlTemplate: 'https://www.amazon.in/s?k={query}',
        trustTier: 'high',
        categoryNote: 'Deals & Prime',
      },
      {
        id: 'flipkart',
        name: 'Flipkart',
        shortLabel: 'Flipkart',
        monogram: 'Fk',
        accentHex: '#3B82F6',
        domains: ['flipkart.com'],
        homeUrl: 'https://www.flipkart.com/',
        searchUrlTemplate: 'https://www.flipkart.com/search?q={query}',
        trustTier: 'high',
        categoryNote: 'Electronics & Home',
      },
      {
        id: 'myntra',
        name: 'Myntra',
        shortLabel: 'Myntra',
        monogram: 'M',
        accentHex: '#EC4899',
        domains: ['myntra.com'],
        homeUrl: 'https://www.myntra.com/',
        searchUrlTemplate: 'https://www.myntra.com/{query}',
        trustTier: 'high',
        categoryNote: 'Fashion & Wearables',
      },
      {
        id: 'croma',
        name: 'Croma',
        shortLabel: 'Croma',
        monogram: 'Cr',
        accentHex: '#10B981',
        domains: ['croma.com'],
        homeUrl: 'https://www.croma.com/',
        searchUrlTemplate: 'https://www.croma.com/searchB?q={query}',
        trustTier: 'high',
        categoryNote: 'Tata Electronics',
      },
    ],
    extraAllowedDomains: [
      'reliancedigital.in',
      'vijaysales.com',
      'tatacliq.com',
      'ajio.com',
      'nykaa.com',
      'snapdeal.com',
      'jiomart.com',
      'apple.com/in',
      'samsung.com/in',
      'dell.com/en-in',
      'hp.com/in-en',
    ],
    excludedForeignDomains: [
      'daraz.com.bd',
      'pickaboo.com',
      'rokomari.com',
      'startech.com.bd',
      'ryans.com',
      'argos.co.uk',
      'currys.co.uk',
      'amazon.co.uk',
      'ebay.co.uk',
      'walmart.com',
      'bestbuy.com',
      'target.com',
      'amazon.com',
      'amazon.ca',
      'amazon.de',
      'amazon.fr',
      'amazon.com.au',
      'daraz.pk',
      'mercadolivre.com.br',
      'trendyol.com',
    ],
    suggestions: ['iPhone 15', 'Gaming Laptop', 'Wireless Headphones', 'Samsung Phone', 'Smartwatch'],
  },
  CA: {
    countryCode: 'CA',
    countryName: 'Canada',
    currencyCode: 'CAD',
    currencySymbol: 'CA$',
    flag: '🇨🇦',
    regionTag: 'ca',
    retailers: [
      {
        id: 'amazon-ca',
        name: 'Amazon Canada',
        shortLabel: 'Amazon CA',
        monogram: 'a',
        accentHex: '#F59E0B',
        domains: ['amazon.ca'],
        homeUrl: 'https://www.amazon.ca/',
        searchUrlTemplate: 'https://www.amazon.ca/s?k={query}',
        trustTier: 'high',
        categoryNote: 'Prime Canada',
      },
      {
        id: 'bestbuy-ca',
        name: 'Best Buy Canada',
        shortLabel: 'Best Buy CA',
        monogram: 'BB',
        accentHex: '#EAB308',
        domains: ['bestbuy.ca'],
        homeUrl: 'https://www.bestbuy.ca/',
        searchUrlTemplate: 'https://www.bestbuy.ca/en-ca/search?search={query}',
        trustTier: 'high',
        categoryNote: 'Tech & Deals',
      },
      {
        id: 'walmart-ca',
        name: 'Walmart Canada',
        shortLabel: 'Walmart CA',
        monogram: 'W',
        accentHex: '#3B82F6',
        domains: ['walmart.ca'],
        homeUrl: 'https://www.walmart.ca/',
        searchUrlTemplate: 'https://www.walmart.ca/search?q={query}',
        trustTier: 'high',
        categoryNote: 'Everyday Low Price',
      },
      {
        id: 'ebay-ca',
        name: 'eBay Canada',
        shortLabel: 'eBay CA',
        monogram: 'eb',
        accentHex: '#EF4444',
        domains: ['ebay.ca'],
        homeUrl: 'https://www.ebay.ca/',
        searchUrlTemplate: 'https://www.ebay.ca/sch/i.html?_nkw={query}',
        trustTier: 'high',
        categoryNote: 'New & Refurbished',
      },
    ],
    extraAllowedDomains: ['canadacomputers.com', 'memoryexpress.com', 'staples.ca', 'costco.ca', 'thesource.ca', 'newegg.ca'],
    excludedForeignDomains: ['daraz.com.bd', 'pickaboo.com', 'rokomari.com', 'argos.co.uk', 'currys.co.uk', 'flipkart.com', 'myntra.com', 'amazon.in', 'amazon.co.uk'],
    suggestions: ['iPhone 15', 'Gaming Laptop', 'Wireless Headphones', 'Dell Laptop', 'Smartwatch'],
  },
  AU: {
    countryCode: 'AU',
    countryName: 'Australia',
    currencyCode: 'AUD',
    currencySymbol: 'A$',
    flag: '🇦🇺',
    regionTag: 'au',
    retailers: [
      {
        id: 'amazon-au',
        name: 'Amazon AU',
        shortLabel: 'Amazon AU',
        monogram: 'a',
        accentHex: '#F59E0B',
        domains: ['amazon.com.au'],
        homeUrl: 'https://www.amazon.com.au/',
        searchUrlTemplate: 'https://www.amazon.com.au/s?k={query}',
        trustTier: 'high',
        categoryNote: 'Prime Australia',
      },
      {
        id: 'jbhifi',
        name: 'JB Hi-Fi',
        shortLabel: 'JB Hi-Fi',
        monogram: 'JB',
        accentHex: '#EAB308',
        domains: ['jbhifi.com.au'],
        homeUrl: 'https://www.jbhifi.com.au/',
        searchUrlTemplate: 'https://www.jbhifi.com.au/search?query={query}',
        trustTier: 'high',
        categoryNote: 'Tech & Audio',
      },
      {
        id: 'harveynorman',
        name: 'Harvey Norman',
        shortLabel: 'Harvey N.',
        monogram: 'HN',
        accentHex: '#3B82F6',
        domains: ['harveynorman.com.au'],
        homeUrl: 'https://www.harveynorman.com.au/',
        searchUrlTemplate: 'https://www.harveynorman.com.au/search?q={query}',
        trustTier: 'high',
        categoryNote: 'Computers & Home',
      },
      {
        id: 'ebay-au',
        name: 'eBay AU',
        shortLabel: 'eBay AU',
        monogram: 'eb',
        accentHex: '#EF4444',
        domains: ['ebay.com.au'],
        homeUrl: 'https://www.ebay.com.au/',
        searchUrlTemplate: 'https://www.ebay.com.au/sch/i.html?_nkw={query}',
        trustTier: 'high',
        categoryNote: 'Deals & Refurb',
      },
    ],
    extraAllowedDomains: ['officeworks.com.au', 'kogan.com', 'thegoodguys.com.au', 'catch.com.au', 'myer.com.au'],
    excludedForeignDomains: ['daraz.com.bd', 'pickaboo.com', 'argos.co.uk', 'currys.co.uk', 'flipkart.com', 'myntra.com', 'amazon.in', 'amazon.co.uk', 'walmart.com', 'bestbuy.com'],
    suggestions: ['iPhone 15', 'Gaming Laptop', 'Wireless Headphones', 'Dell Laptop', 'Smartwatch'],
  },
  DE: {
    countryCode: 'DE',
    countryName: 'Germany',
    currencyCode: 'EUR',
    currencySymbol: '€',
    flag: '🇩🇪',
    regionTag: 'de',
    retailers: [
      {
        id: 'amazon-de',
        name: 'Amazon DE',
        shortLabel: 'Amazon DE',
        monogram: 'a',
        accentHex: '#F59E0B',
        domains: ['amazon.de'],
        homeUrl: 'https://www.amazon.de/',
        searchUrlTemplate: 'https://www.amazon.de/s?k={query}',
        trustTier: 'high',
        categoryNote: 'Prime Deutschland',
      },
      {
        id: 'mediamarkt',
        name: 'MediaMarkt',
        shortLabel: 'MediaMarkt',
        monogram: 'MM',
        accentHex: '#EF4444',
        domains: ['mediamarkt.de'],
        homeUrl: 'https://www.mediamarkt.de/',
        searchUrlTemplate: 'https://www.mediamarkt.de/de/search.html?query={query}',
        trustTier: 'high',
        categoryNote: 'Tech & Appliances',
      },
      {
        id: 'saturn',
        name: 'Saturn',
        shortLabel: 'Saturn',
        monogram: 'Sa',
        accentHex: '#F97316',
        domains: ['saturn.de'],
        homeUrl: 'https://www.saturn.de/',
        searchUrlTemplate: 'https://www.saturn.de/de/search.html?query={query}',
        trustTier: 'high',
        categoryNote: 'Electronics',
      },
      {
        id: 'ebay-de',
        name: 'eBay DE',
        shortLabel: 'eBay DE',
        monogram: 'eb',
        accentHex: '#3B82F6',
        domains: ['ebay.de'],
        homeUrl: 'https://www.ebay.de/',
        searchUrlTemplate: 'https://www.ebay.de/sch/i.html?_nkw={query}',
        trustTier: 'high',
        categoryNote: 'Marketplace',
      },
    ],
    extraAllowedDomains: ['otto.de', 'notebooksbilliger.de', 'alternate.de', 'cyberport.de', 'zalando.de'],
    excludedForeignDomains: ['daraz.com.bd', 'pickaboo.com', 'argos.co.uk', 'currys.co.uk', 'flipkart.com', 'walmart.com', 'bestbuy.com'],
    suggestions: ['iPhone 15', 'Gaming Laptop', 'Wireless Headphones', 'Dell Laptop', 'Smartwatch'],
  },
  AE: {
    countryCode: 'AE',
    countryName: 'United Arab Emirates',
    currencyCode: 'AED',
    currencySymbol: 'AED ',
    flag: '🇦🇪',
    regionTag: 'ae',
    retailers: [
      {
        id: 'amazon-ae',
        name: 'Amazon UAE',
        shortLabel: 'Amazon AE',
        monogram: 'a',
        accentHex: '#F59E0B',
        domains: ['amazon.ae'],
        homeUrl: 'https://www.amazon.ae/',
        searchUrlTemplate: 'https://www.amazon.ae/s?k={query}',
        trustTier: 'high',
        categoryNote: 'UAE Prime',
      },
      {
        id: 'noon',
        name: 'noon',
        shortLabel: 'noon',
        monogram: 'n',
        accentHex: '#EAB308',
        domains: ['noon.com'],
        homeUrl: 'https://www.noon.com/uae-en/',
        searchUrlTemplate: 'https://www.noon.com/uae-en/search/?q={query}',
        trustTier: 'high',
        categoryNote: 'Fast Local Delivery',
      },
      {
        id: 'sharafdg',
        name: 'Sharaf DG',
        shortLabel: 'Sharaf DG',
        monogram: 'DG',
        accentHex: '#3B82F6',
        domains: ['sharafdg.com'],
        homeUrl: 'https://uae.sharafdg.com/',
        searchUrlTemplate: 'https://uae.sharafdg.com/?q={query}',
        trustTier: 'high',
        categoryNote: 'Electronics',
      },
      {
        id: 'carrefour-ae',
        name: 'Carrefour UAE',
        shortLabel: 'Carrefour',
        monogram: 'Cf',
        accentHex: '#0EA5E9',
        domains: ['carrefouruae.com'],
        homeUrl: 'https://www.carrefouruae.com/',
        searchUrlTemplate: 'https://www.carrefouruae.com/mafuae/en/search?keyword={query}',
        trustTier: 'high',
        categoryNote: 'Hypermarket Deals',
      },
    ],
    extraAllowedDomains: ['jumbo.ae', 'emax.ae', 'virginmegastore.ae'],
    excludedForeignDomains: ['daraz.com.bd', 'pickaboo.com', 'argos.co.uk', 'currys.co.uk', 'flipkart.com', 'walmart.com', 'bestbuy.com'],
    suggestions: ['iPhone 15', 'Gaming Laptop', 'Wireless Headphones', 'Samsung Phone', 'Smartwatch'],
  },
  PK: {
    countryCode: 'PK',
    countryName: 'Pakistan',
    currencyCode: 'PKR',
    currencySymbol: 'Rs ',
    flag: '🇵🇰',
    regionTag: 'pk',
    retailers: [
      {
        id: 'daraz-pk',
        name: 'Daraz Pakistan',
        shortLabel: 'Daraz PK',
        monogram: 'Dz',
        accentHex: '#F97316',
        domains: ['daraz.pk'],
        homeUrl: 'https://www.daraz.pk/',
        searchUrlTemplate: 'https://www.daraz.pk/catalog/?q={query}',
        trustTier: 'high',
        categoryNote: 'Marketplace',
      },
      {
        id: 'priceoye',
        name: 'PriceOye',
        shortLabel: 'PriceOye',
        monogram: 'PO',
        accentHex: '#0EA5E9',
        domains: ['priceoye.pk'],
        homeUrl: 'https://priceoye.pk/',
        searchUrlTemplate: 'https://priceoye.pk/search?q={query}',
        trustTier: 'high',
        categoryNote: 'Phones & Tech',
      },
      {
        id: 'telemart',
        name: 'Telemart',
        shortLabel: 'Telemart',
        monogram: 'Tm',
        accentHex: '#10B981',
        domains: ['telemart.pk'],
        homeUrl: 'https://www.telemart.pk/',
        searchUrlTemplate: 'https://www.telemart.pk/search?q={query}',
        trustTier: 'high',
        categoryNote: 'Electronics',
      },
      {
        id: 'czone',
        name: 'Computer Zone',
        shortLabel: 'CZone',
        monogram: 'CZ',
        accentHex: '#6366F1',
        domains: ['czone.com.pk'],
        homeUrl: 'https://www.czone.com.pk/',
        searchUrlTemplate: 'https://www.czone.com.pk/search.aspx?kw={query}',
        trustTier: 'high',
        categoryNote: 'Laptops & PC',
      },
    ],
    extraAllowedDomains: ['homeshopping.pk', 'mega.pk', 'paklap.pk'],
    excludedForeignDomains: ['daraz.com.bd', 'pickaboo.com', 'argos.co.uk', 'currys.co.uk', 'flipkart.com', 'walmart.com', 'bestbuy.com'],
    suggestions: ['Samsung Phone', 'Dell Laptop', 'Wireless Earbuds', 'Gaming Laptop', 'Smartwatch'],
  },
};

export const FEATURED_COUNTRY_CODES = ['GB', 'BD', 'US', 'IN', 'CA', 'AU', 'DE', 'AE', 'PK'] as const;

const GLOBAL_EXCLUDED_REGIONAL_ONLY = [
  'daraz.com.bd',
  'pickaboo.com',
  'rokomari.com',
  'startech.com.bd',
  'argos.co.uk',
  'currys.co.uk',
  'flipkart.com',
  'myntra.com',
];

export function getCountryShoppingConfig(
  countryCode: string,
  fallbackCountryName?: string,
  fallbackCurrencyCode?: string
): CountryShoppingConfig {
  const code = (countryCode || 'US').trim().toUpperCase();
  if (COUNTRY_CONFIGS[code]) return COUNTRY_CONFIGS[code];

  const currencyCode = (fallbackCurrencyCode || 'USD').trim().toUpperCase().slice(0, 3);
  const name = fallbackCountryName?.trim() || code;
  const flag = getCountryFlagEmoji(code);

  return {
    countryCode: code,
    countryName: name,
    currencyCode,
    currencySymbol: currencyCode === 'GBP' ? '£' : currencyCode === 'EUR' ? '€' : currencyCode === 'USD' ? '$' : `${currencyCode} `,
    flag,
    regionTag: code.toLowerCase(),
    retailers: [
      {
        id: 'amazon-global',
        name: 'Amazon',
        shortLabel: 'Amazon',
        monogram: 'a',
        accentHex: '#F59E0B',
        domains: ['amazon.com'],
        homeUrl: 'https://www.amazon.com/',
        searchUrlTemplate: 'https://www.amazon.com/s?k={query}',
        trustTier: 'high',
        categoryNote: 'Global Shipping',
      },
      {
        id: 'ebay-global',
        name: 'eBay',
        shortLabel: 'eBay',
        monogram: 'eb',
        accentHex: '#3B82F6',
        domains: ['ebay.com'],
        homeUrl: 'https://www.ebay.com/',
        searchUrlTemplate: 'https://www.ebay.com/sch/i.html?_nkw={query}',
        trustTier: 'high',
        categoryNote: 'Worldwide Sellers',
      },
      {
        id: 'aliexpress',
        name: 'AliExpress',
        shortLabel: 'AliExpress',
        monogram: 'AE',
        accentHex: '#EF4444',
        domains: ['aliexpress.com'],
        homeUrl: 'https://www.aliexpress.com/',
        searchUrlTemplate: 'https://www.aliexpress.com/wholesale?SearchText={query}',
        trustTier: 'standard',
        categoryNote: 'International',
      },
      {
        id: 'apple-global',
        name: 'Official Brands',
        shortLabel: 'Apple',
        monogram: 'Ap',
        accentHex: '#10B981',
        domains: ['apple.com'],
        homeUrl: 'https://www.apple.com/shop',
        searchUrlTemplate: 'https://www.apple.com/us/search/{query}',
        trustTier: 'high',
        categoryNote: 'Direct Store',
      },
    ],
    extraAllowedDomains: ['samsung.com', 'sony.com', 'dell.com', 'lenovo.com', 'hp.com', 'nike.com', 'adidas.com'],
    excludedForeignDomains: GLOBAL_EXCLUDED_REGIONAL_ONLY,
    suggestions: ['iPhone 15', 'Gaming Laptop', 'Wireless Headphones', 'Dell Laptop', 'Smartwatch'],
  };
}

export function getRetailerSearchUrl(retailer: CountryRetailer, query: string): string {
  const clean = query.trim();
  if (!clean) return retailer.homeUrl;
  return retailer.searchUrlTemplate.replace('{query}', encodeURIComponent(clean));
}

function normalizeHostAndPath(urlOrDomain: string): { host: string; full: string } {
  const raw = (urlOrDomain || '').trim().toLowerCase();
  if (!raw) return { host: '', full: '' };
  try {
    const parsed = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    const host = parsed.hostname.replace(/^www\./, '');
    return { host, full: `${host}${parsed.pathname}` };
  } catch {
    return { host: raw.replace(/^www\./, '').split('/')[0] || '', full: raw };
  }
}

export function matchesDomainPattern(urlOrDomain: string, pattern: string): boolean {
  const { host, full } = normalizeHostAndPath(urlOrDomain);
  const cleanPattern = pattern.trim().toLowerCase().replace(/^www\./, '');
  if (!host || !cleanPattern) return false;
  if (cleanPattern.includes('/')) {
    return full.startsWith(cleanPattern) || full.includes(`.${cleanPattern}`);
  }
  return host === cleanPattern || host.endsWith(`.${cleanPattern}`);
}

export function isRetailerAllowedForCountry(urlOrDomain: string, countryCode: string): boolean {
  const config = getCountryShoppingConfig(countryCode);
  const { host } = normalizeHostAndPath(urlOrDomain);
  if (!host) return false;

  // Explicit match in country's primary retailers or extra allowed domains always wins.
  const allAllowed = [
    ...config.retailers.flatMap((r) => r.domains),
    ...config.extraAllowedDomains,
  ];
  if (allAllowed.some((d) => matchesDomainPattern(urlOrDomain, d))) return true;

  // Exclude known foreign-only retailers strictly.
  if (config.excludedForeignDomains.some((d) => matchesDomainPattern(urlOrDomain, d))) {
    return false;
  }

  return true;
}

export function isTrustedCountryRetailer(urlOrDomain: string, countryCode: string): boolean {
  const config = getCountryShoppingConfig(countryCode);
  const allAllowed = [
    ...config.retailers.flatMap((r) => r.domains),
    ...config.extraAllowedDomains,
  ];
  return allAllowed.some((d) => matchesDomainPattern(urlOrDomain, d));
}

export function getCountryRetailerNames(countryCode: string): string[] {
  return getCountryShoppingConfig(countryCode).retailers.map((r) => r.name);
}

export function listSelectableCountries(): Array<{
  code: string;
  name: string;
  currencyCode: string;
  flag: string;
}> {
  return FEATURED_COUNTRY_CODES.map((code) => {
    const c = COUNTRY_CONFIGS[code];
    return {
      code: c.countryCode,
      name: c.countryName,
      currencyCode: c.currencyCode,
      flag: c.flag,
    };
  });
}
