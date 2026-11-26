import { calculateMultiWaypointRoute } from './multiWaypointRoutingApi.ts';
import type { RouteItineraryDraft } from './routeItinerary.ts';
import type { MultiWaypointRoutingResult } from './multiWaypointRoutingTypes.ts';

export type MultiWaypointRoutingState =
  | { status: 'idle' }
  | {
    status: 'loading';
    requestId: string;
    draftId: string;
    contextKey: string;
  }
  | {
    status: 'success';
    requestId: string;
    draftId: string;
    contextKey: string;
    result: MultiWaypointRoutingResult;
  }
  | {
    status: 'error';
    requestId: string;
    draftId: string;
    contextKey: string;
    message: string;
  };

type CalculateMultiWaypointRoute = typeof calculateMultiWaypointRoute;

export function isMultiWaypointRoutingStateCurrent(
  state: MultiWaypointRoutingState,
  draftId: string,
  contextKey: string
): boolean {
  return state.status !== 'idle'
    && state.draftId === draftId
    && state.contextKey === contextKey;
}

export class MultiWaypointRoutingController {
  private currentRequest: {
    requestId: string;
    draftId: string;
    contextKey: string;
    controller: AbortController | null;
  } | null = null;
  private requestSequence = 0;
  private state: MultiWaypointRoutingState = { status: 'idle' };
  private readonly onStateChange: (state: MultiWaypointRoutingState) => void;
  private readonly calculate: CalculateMultiWaypointRoute;

  constructor(
    onStateChange: (state: MultiWaypointRoutingState) => void,
    calculate: CalculateMultiWaypointRoute = calculateMultiWaypointRoute
  ) {
    this.onStateChange = onStateChange;
    this.calculate = calculate;
  }

  start(draft: RouteItineraryDraft, contextKey: string): void {
    if (
      this.currentRequest?.draftId === draft.id
      && this.currentRequest.contextKey === contextKey
      && this.state.status === 'loading'
    ) {
      return;
    }

    this.currentRequest?.controller?.abort();
    const requestId = `multi-route-${++this.requestSequence}`;
    const controller = new AbortController();
    const request: {
      requestId: string;
      draftId: string;
      contextKey: string;
      controller: AbortController | null;
    } = {
      requestId,
      draftId: draft.id,
      contextKey,
      controller
    };
    this.currentRequest = request;
    this.publish({
      status: 'loading',
      requestId,
      draftId: draft.id,
      contextKey
    });

    let calculation: Promise<MultiWaypointRoutingResult>;
    try {
      calculation = this.calculate(draft, requestId, controller.signal);
    } catch (error: unknown) {
      calculation = Promise.reject(error);
    }

    void calculation
      .then((result) => {
        if (this.currentRequest !== request || controller.signal.aborted) return;
        this.publish({
          status: 'success',
          requestId,
          draftId: draft.id,
          contextKey,
          result
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || this.currentRequest !== request) return;
        this.publish({
          status: 'error',
          requestId,
          draftId: draft.id,
          contextKey,
          message: error instanceof Error
            ? error.message
            : 'Multi-waypoint route calculation failed.'
        });
      })
      .finally(() => {
        if (this.currentRequest === request) {
          request.controller = null;
        }
      });
  }

  invalidateIfContextChanged(draftId: string | null, contextKey: string): void {
    const current = this.currentRequest;
    if (
      current
      && (current.draftId !== draftId || current.contextKey !== contextKey)
    ) {
      this.cancel();
    }
  }

  cancel(): void {
    const current = this.currentRequest;
    this.currentRequest = null;
    current?.controller?.abort();
    if (this.state.status !== 'idle') {
      this.publish({ status: 'idle' });
    }
  }

  dispose(): void {
    const current = this.currentRequest;
    this.currentRequest = null;
    current?.controller?.abort();
  }

  private publish(state: MultiWaypointRoutingState): void {
    this.state = state;
    this.onStateChange(state);
  }
}
