import React from 'react';
import type { TripLocationSelection } from './locationResolution.ts';
import type { RoutePoiDiscoveryState } from '../../services/routePoiLifecycle.ts';
import type { MultiWaypointRoutingState } from '../../services/multiWaypointRoutingLifecycle.ts';
import type { RouteItineraryDraft } from '../../services/routeItinerary.ts';
import type { RoutingResult } from '../../services/routingTypes.ts';
import { useRouteItineraryWorkflow } from './useRouteItineraryWorkflow.ts';
import { TripItineraryOutput } from './TripItineraryOutput.tsx';
import { RoutePoiCandidateList } from './RoutePoiCandidateList.tsx';

export { TripItineraryOutput } from './TripItineraryOutput.tsx';
export { RoutePoiCandidateList } from './RoutePoiCandidateList.tsx';
export { useRouteItineraryWorkflow } from './useRouteItineraryWorkflow.ts';

export interface RoutePoiResultsProps {
  route: RoutingResult;
  routeRequestKey: string;
  expectedDiscoveryRequestKey: string | null;
  origin: TripLocationSelection;
  destination: TripLocationSelection;
  state: RoutePoiDiscoveryState;
  multiWaypointRoutingState: MultiWaypointRoutingState;
  multiWaypointContextKey: string;
  onRetry: () => void;
  onInvalidateMultiWaypointRoute: () => void;
  onMultiWaypointDraftContextChange: (draftId: string | null, contextKey: string) => void;
  onCalculateMultiWaypointRoute: (draft: RouteItineraryDraft, contextKey: string) => void;
  initialStartTime?: string;
  initialAvailableDurationHours?: number | null;
  initialCoupleBudget?: number | null;
}

export const RoutePoiResults: React.FC<RoutePoiResultsProps> = ({
  route,
  routeRequestKey,
  expectedDiscoveryRequestKey,
  origin,
  destination,
  state,
  multiWaypointRoutingState,
  multiWaypointContextKey,
  onRetry,
  onInvalidateMultiWaypointRoute,
  onMultiWaypointDraftContextChange,
  onCalculateMultiWaypointRoute,
  initialStartTime,
  initialAvailableDurationHours,
  initialCoupleBudget
}) => {
  const workflow = useRouteItineraryWorkflow({
    route,
    routeRequestKey,
    expectedDiscoveryRequestKey,
    origin,
    destination,
    discovery: state,
    multiWaypointRoutingState,
    multiWaypointContextKey,
    onRetry,
    onInvalidateMultiWaypointRoute,
    onMultiWaypointDraftContextChange,
    onCalculateMultiWaypointRoute,
    initialStartTime,
    initialAvailableDurationHours,
    initialCoupleBudget
  });

  return (
    <div className="space-y-6">
      {/* Trip Itinerary Output */}
      <TripItineraryOutput
        itineraryDraft={workflow.itineraryDraft}
        isDraftValid={workflow.isDraftValid}
        fallbackRoute={route}
        currentMultiWaypointState={workflow.currentMultiWaypointState}
        mapRoutePresentation={workflow.mapRoutePresentation}
        itineraryPlan={workflow.itineraryPlan}
        conflictAnalysis={workflow.conflictAnalysis}
        dismissedConflictProposalIds={workflow.dismissedConflictProposalIds}
        conflictProposalError={workflow.conflictProposalError}
        onAcceptConflictProposal={workflow.handleAcceptConflictProposal}
        onRejectConflictProposal={workflow.handleRejectConflictProposal}
        items={workflow.items}
        mapItems={workflow.mapItems}
        canCalculateMultiWaypointRoute={workflow.canCalculateMultiWaypointRoute}
        multiWaypointContextKey={multiWaypointContextKey}
        onCalculateMultiWaypointRoute={onCalculateMultiWaypointRoute}
        onOptimizeItinerary={workflow.handleOptimizeItinerary}
        optimizationNotice={workflow.optimizationNotice}
        onDismissOptimizationNotice={() => workflow.setOptimizationNotice(null)}
        startTime={workflow.startTime}
        onStartTimeChange={workflow.setStartTime}
        availableDurationHours={workflow.availableDurationHours}
        onAvailableDurationHoursChange={workflow.setAvailableDurationHours}
        coupleBudget={workflow.coupleBudget}
        onCoupleBudgetChange={workflow.setCoupleBudget}
        onSetVisitDuration={workflow.handleSetVisitDuration}
        onRemoveStop={workflow.handleRemoveSelected}
        orderingMode={workflow.orderingMode}
        onReorderSelectedStop={workflow.handleReorderSelectedStop}
        aiQuery={workflow.aiQuery}
        onAiQueryChange={workflow.setAiQuery}
        isAiRefining={workflow.isAiRefining}
        aiRefinementError={workflow.aiRefinementError}
        onDismissAiRefinementError={() => workflow.setAiRefinementError(null)}
        aiRefinementResult={workflow.aiRefinementResult}
        appliedRecIds={workflow.appliedRecIds}
        dismissedRecIds={workflow.dismissedRecIds}
        onAiRefineSubmit={workflow.handleAiRefineSubmit}
        onAcceptRecommendation={workflow.handleAcceptRecommendation}
        onDismissRecommendation={workflow.handleDismissRecommendation}
        focusedRoutePoiMarkerKey={workflow.focusedRoutePoiMarkerKey}
        onMarkerSelect={workflow.handleMarkerSelection}
        selectedMarkerKeys={workflow.selectedMarkerKeys}
        discoveryState={workflow.effectiveDiscovery}
        selectedCandidateIds={workflow.selectedIds}
        cardRefs={workflow.cardRefs}
        onCardToggle={workflow.handleCardToggle}
        onFocusMarker={workflow.setFocusedRoutePoiMarkerKey}
        onRetryDiscovery={onRetry}
      />
    </div>
  );
};
