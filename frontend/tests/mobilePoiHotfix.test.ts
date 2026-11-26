import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const poiList = readFileSync(new URL('../src/components/itinerary/RoutePoiCandidateList.tsx', import.meta.url), 'utf8');
const output = readFileSync(new URL('../src/components/itinerary/TripItineraryOutput.tsx', import.meta.url), 'utf8');

test('Mobile POI card uses natural word wrapping and does not use break-all', () => {
  assert.match(poiList, /break-words/);
  assert.doesNotMatch(poiList, /break-all/);
  assert.match(poiList, /getCandidateName\(candidate\)/);
});

test('Mobile POI card has full-width touch-friendly action button at bottom and preserves desktop header button', () => {
  // Desktop button is hidden on mobile (< sm:) and visible on sm:
  assert.match(poiList, /hidden sm:block shrink-0/);
  // Mobile button is block sm:hidden, full-width w-full, min-h-[44px] touch target
  assert.match(poiList, /block sm:hidden border-t/);
  assert.match(poiList, /min-h-\[44px\] w-full/);
  assert.match(poiList, /Thêm vào hành trình/);
  assert.match(poiList, /Đã thêm · Bỏ khỏi hành trình/);
});

test('Collapsible POI list renders 3 items by default on mobile with Xem thêm and Thu gọn controls', () => {
  assert.match(poiList, /INITIAL_MOBILE_COUNT = 3/);
  assert.match(poiList, /MOBILE_PAGE_STEP = 5/);
  assert.match(poiList, /data-testid="route-poi-mobile-collapse-controls"/);
  assert.match(poiList, /data-testid="route-poi-see-more-button"/);
  assert.match(poiList, /data-testid="route-poi-collapse-button"/);
  assert.match(poiList, /Xem thêm \(\+/);
  assert.match(poiList, /Thu gọn \(về/);
  assert.match(poiList, /Đang xem.*\/.*địa điểm/);
});

test('Search bar filters full candidate pool and resets mobile pagination cleanly', () => {
  assert.match(poiList, /removeVietnameseDiacritics\(searchQuery\)/);
  assert.match(poiList, /setMobileVisibleCount\(INITIAL_MOBILE_COUNT\)/);
  assert.match(poiList, /data-testid="route-poi-search-bar"/);
  // Search input has text-base on mobile to avoid iOS auto-zoom
  assert.match(poiList, /text-base.*sm:text-sm/);
});

test('Mobile quick navigation bar links to Itinerary, POIs, and AI Assistant sections smoothly', () => {
  assert.match(output, /data-testid="mobile-quick-navigation"/);
  assert.match(output, /selected-stops-panel/);
  assert.match(output, /route-poi-panel/);
  assert.match(output, /ai-itinerary-refinement-section/);
  assert.match(output, /scroll-mt-28/);
  assert.match(output, /md:hidden/);
  // AI Refine input uses text-base on mobile to prevent iOS auto-zoom
  assert.match(output, /data-testid="ai-refine-input"/);
  assert.match(output, /text-base sm:text-sm/);
});
