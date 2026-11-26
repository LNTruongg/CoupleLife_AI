import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const planner = readFileSync(new URL('../src/components/itinerary/ItineraryPlanner.tsx', import.meta.url), 'utf8');
const output = readFileSync(new URL('../src/components/itinerary/TripItineraryOutput.tsx', import.meta.url), 'utf8');
const poiList = readFileSync(new URL('../src/components/itinerary/RoutePoiCandidateList.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

test('unified output exposes an edit-settings action that reopens the existing input panel', () => {
  assert.match(output, /data-testid="edit-trip-settings-button"/);
  assert.match(planner, /onEditTripSettings=\{\(\) =>/);
  assert.match(planner, /\(isTripInputOpen \|\| \(!hasRecommendationResults && !isRouteItineraryActive\)\)/);
  assert.match(planner, /ref=\{inputPanelRef\}/);
});

test('active matching-place output does not render the obsolete four-step heading', () => {
  assert.doesNotMatch(planner, /BƯỚC 2 TRONG 4/);
  assert.doesNotMatch(planner, /CHỌN 1–3 ĐỊA ĐIỂM YÊU THÍCH/);
  assert.match(planner, /Matching places/);
});

test('unified itinerary stretches the bounded POI panel to the natural stops height', () => {
  assert.doesNotMatch(output, /Top\s*10|TOP\s*10|Top 10 Recommended/i);
  assert.match(planner, /onChooseAsAnchor/);
  assert.match(poiList, /data-testid="route-poi-scroll-list"/);
  assert.doesNotMatch(poiList, /h-\[min\(520px,60vh\)\]/);
  assert.match(poiList, /overflow-y-auto/);
  assert.match(poiList, /overscroll-contain/);
  assert.match(poiList, /flex min-h-0 flex-1 flex-col/);
  assert.match(poiList, /flex shrink-0 flex-col/);
  assert.match(output, /data-testid="itinerary-two-panel-layout"/);
  assert.match(output, /data-testid="selected-stops-panel"/);
  assert.match(output, /data-testid="itinerary-timeline"/);
  assert.match(output, /data-testid="selected-stops-content"/);
  assert.match(output, /data-testid="route-poi-panel"/);
  assert.match(output, /grid min-w-0 items-stretch/);
  assert.match(output, /route-poi-grid-item min-h-0 min-w-0 self-stretch flex flex-col lg:col-span-7/);
  assert.match(styles, /@media \(min-width: 1024px\)[\s\S]*?\.route-poi-grid-item\s*\{\s*contain:\s*size;/);
  assert.doesNotMatch(output, /h-\[min\(420px,70vh\)\]|min-h-\[280px\]/);
  const selectedStopsPanel = output.slice(
    output.indexOf('data-testid="selected-stops-panel"'),
    output.indexOf('data-testid="selected-stops-content"')
  );
  assert.doesNotMatch(selectedStopsPanel, /h-\[min\(420px,70vh\)\]|min-h-\[280px\]|overflow-y-(?:auto|scroll)|overflow-hidden/);
  assert.match(poiList, /overflow-y-auto/);
  assert.match(poiList, /min-h-0 min-w-0 flex-1/);
  assert.match(poiList, /data-lenis-prevent-wheel/);
  const timelineSection = output.slice(
    output.indexOf('data-testid="itinerary-timeline"'),
    output.indexOf('data-testid="route-poi-panel"')
  );
  assert.doesNotMatch(timelineSection.slice(0, timelineSection.indexOf('data-testid="itinerary-two-panel-layout"')), /overflow-y-(?:auto|scroll)|overflow-hidden/);
});

test('matching cards are gated off when the route itinerary is active', () => {
  assert.match(planner, /const isRouteItineraryActive = routeState\.status === 'success'/);
  assert.match(planner, /&& !isRouteItineraryActive;/);
  assert.match(planner, /showRecommendationResults && hasSearched && !isLoading/);
});
