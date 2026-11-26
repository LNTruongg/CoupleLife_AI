import {
  VENUE_IMAGES_CATALOG,
  FALLBACK_VENUE_IMAGE,
  type VenueImageMeta
} from '../data/venueImagesManifest';

/**
 * Normalizes text to lowercase ASCII without diacritics for resilient keyword matching.
 */
function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

/**
 * Computes a deterministic integer hash from a string to ensure
 * stable image mapping per venue ID without re-randomizing across renders.
 */
function getStableHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

/**
 * Resolves the most accurate category key based on venue name and category text.
 */
function detectVenueCategory(name: string, category: string | null | undefined): string {
  const combined = normalizeText(`${name} ${category ?? ''}`);

  // Specific food keywords take highest precedence
  if (combined.includes('kem') || combined.includes('ice cream') || combined.includes('gelato') || combined.includes('baskin')) {
    return 'kem';
  }
  if (combined.includes('bun thit nuong')) {
    return 'bun-thit-nuong';
  }
  if (combined.includes('banh canh')) {
    return 'banh-canh';
  }
  if (
    combined.includes('pho ') ||
    combined.includes('pho-') ||
    combined.endsWith('pho') ||
    combined.includes('bun bo') ||
    combined.includes('hu tieu') ||
    combined.includes('mi quang')
  ) {
    return 'pho-bun-bo';
  }
  if (combined.includes('com tam') || combined.includes('com suon') || combined.includes('giao com')) {
    return 'com-tam';
  }
  if (
    combined.includes('lau ') ||
    combined.includes('lau-') ||
    combined.includes('nuong') ||
    combined.includes('bbq') ||
    combined.includes('hotpot') ||
    combined.includes('quan nhau')
  ) {
    return 'lau-nuong';
  }
  if (
    combined.includes('hai san') ||
    combined.includes('seafood') ||
    combined.includes('oc ') ||
    combined.includes('cua ') ||
    combined.includes('tom ')
  ) {
    return 'hai-san';
  }
  if (
    combined.includes('tra sua') ||
    combined.includes('milk tea') ||
    combined.includes('boba') ||
    combined.includes('phuc long') ||
    combined.includes('gong cha') ||
    combined.includes('tra trai cay')
  ) {
    return 'tra-sua';
  }
  if (combined.includes('che ') || combined.includes('che-') || combined.includes('khuc bach')) {
    return 'che';
  }
  if (
    combined.includes('banh ngot') ||
    combined.includes('bakery') ||
    combined.includes('croissant') ||
    combined.includes('marou') ||
    combined.includes('tiem banh') ||
    combined.includes('dessert')
  ) {
    return 'banh-ngot';
  }
  if (
    combined.includes('cafe') ||
    combined.includes('ca phe') ||
    combined.includes('coffee') ||
    combined.includes('highlands') ||
    combined.includes('starbucks')
  ) {
    return 'cafe';
  }
  if (combined.includes('chay') || combined.includes('vegetarian') || combined.includes('vegan')) {
    return 'chay';
  }
  if (combined.includes('an vat') || combined.includes('via he') || combined.includes('street food')) {
    return 'street-food';
  }
  if (combined.includes('quan an') || combined.includes('eatery')) {
    return 'eatery';
  }
  if (combined.includes('nha hang') || combined.includes('sang trong') || combined.includes('fine dining') || combined.includes('restaurant')) {
    return 'restaurant';
  }

  // Fallback category mapping from POI category string
  if (category) {
    const catNorm = normalizeText(category);
    if (catNorm.includes('cafe') || catNorm.includes('dessert')) return 'cafe';
    if (catNorm.includes('nha hang') || catNorm.includes('sang trong')) return 'restaurant';
    if (catNorm.includes('an chay')) return 'chay';
    if (catNorm.includes('an vat')) return 'street-food';
    if (catNorm.includes('tiem banh')) return 'banh-ngot';
    if (catNorm.includes('quan an')) return 'eatery';
  }

  return 'restaurant';
}

export interface VenueIllustrationResult {
  imageMeta: VenueImageMeta;
  attributionText: string;
}

/**
 * Resolves a high-quality, local AWS-ready WebP illustration image for any venue stop.
 * Selection is stable by venue ID (or name), preventing random changes across renders.
 */
export function resolveVenueIllustration(venue: {
  id?: string | null;
  name?: string | null;
  category?: string | null;
}): VenueIllustrationResult {
  const name = venue.name || 'Địa điểm';
  const detectedCategory = detectVenueCategory(name, venue.category);

  const matchedImages = VENUE_IMAGES_CATALOG.filter(
    (item) => item.category === detectedCategory
  );

  const candidatePool = matchedImages.length > 0
    ? matchedImages
    : VENUE_IMAGES_CATALOG.filter((item) => item.category === 'restaurant');

  const pool = candidatePool.length > 0 ? candidatePool : [FALLBACK_VENUE_IMAGE];

  // Stable selection based on venue id or name
  const seed = venue.id || name;
  const selectedIndex = getStableHash(seed) % pool.length;
  const imageMeta = pool[selectedIndex];

  return {
    imageMeta,
    attributionText: `Ảnh minh họa · Ảnh: ${imageMeta.author} / ${imageMeta.source}`
  };
}
