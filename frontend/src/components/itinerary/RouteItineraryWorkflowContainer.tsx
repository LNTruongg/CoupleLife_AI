import React from 'react';
import type { TripLocationSelection } from './locationResolution.ts';
import type { RoutePoiDiscoveryState } from '../../services/routePoiLifecycle.ts';
import type { MultiWaypointRoutingState } from '../../services/multiWaypointRoutingLifecycle.ts';
import type { RouteItineraryDraft } from '../../services/routeItinerary.ts';
import type { RoutingResult } from '../../services/routingTypes.ts';
import { useRouteItineraryWorkflow } from './useRouteItineraryWorkflow.ts';
import { TripItineraryOutput } from './TripItineraryOutput.tsx';

export interface RouteItineraryWorkflowContainerProps {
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
  initialSelectedStopIds?: string[];
  initialCustomVisitDurations?: Record<string, number>;
  planDate?: string;
  transportationMode?: string;
  datePreferences?: string[];
  planningNotes?: string;
  renderRouteInputs?: () => React.ReactNode;
  onEditTripSettings?: () => void;
  onWorkflowSnapshotChange?: (snapshot: any) => void;
}

export const RouteItineraryWorkflowContainer: React.FC<RouteItineraryWorkflowContainerProps> = ({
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
  initialCoupleBudget,
  initialSelectedStopIds,
  initialCustomVisitDurations,
  planDate,
  transportationMode,
  datePreferences,
  planningNotes,
  renderRouteInputs,
  onEditTripSettings,
  onWorkflowSnapshotChange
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
    initialCoupleBudget,
    initialSelectedStopIds,
    initialCustomVisitDurations,
    planDate,
    transportationMode,
    datePreferences,
    planningNotes
  });

  React.useEffect(() => {
    if (onWorkflowSnapshotChange) {
      onWorkflowSnapshotChange({
        itineraryDraft: workflow.itineraryDraft,
        isDraftValid: workflow.isDraftValid,
        itineraryPlan: workflow.itineraryPlan,
        mapRoutePresentation: workflow.mapRoutePresentation,
        currentMultiWaypointState: workflow.currentMultiWaypointState,
        conflictAnalysis: workflow.conflictAnalysis,
        aiRefinementResult: workflow.aiRefinementResult,
        googleMapsUrl: workflow.googleMapsUrl,
        startTime: workflow.startTime,
        availableDurationHours: workflow.availableDurationHours,
        coupleBudget: workflow.coupleBudget,
      });
    }
  }, [
    workflow.itineraryDraft,
    workflow.isDraftValid,
    workflow.itineraryPlan,
    workflow.mapRoutePresentation,
    workflow.currentMultiWaypointState,
    workflow.conflictAnalysis,
    workflow.aiRefinementResult,
    workflow.googleMapsUrl,
    workflow.startTime,
    workflow.availableDurationHours,
    workflow.coupleBudget,
    onWorkflowSnapshotChange
  ]);

  return (
    <div className="space-y-6" data-testid="route-itinerary-workflow-container">
      {/* Optional injected inputs */}
      {renderRouteInputs && (
        <div className="rounded-2xl border border-[#E5D0CB] bg-white p-4 sm:p-6 shadow-sm">
          {renderRouteInputs()}
        </div>
      )}

      {/* ======================================================= */}
      {/* UNIFIED OUTPUT: TRIP ITINERARY + ONLINE MAP + POI LIST  */}
      {/* ======================================================= */}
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
        googleMapsUrl={workflow.googleMapsUrl}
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
        // Unified Candidate Discovery props
        discoveryState={workflow.effectiveDiscovery}
        selectedCandidateIds={workflow.selectedIds}
        cardRefs={workflow.cardRefs}
        onCardToggle={workflow.handleCardToggle}
        onFocusMarker={workflow.setFocusedRoutePoiMarkerKey}
        onRetryDiscovery={onRetry}
        onEditTripSettings={onEditTripSettings}
      />
    </div>
  );
};
