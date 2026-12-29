import type {
  ArrivalConfig,
  ArrivalState,
  Coordinates,
  GpsSample,
  OfflineRegion,
  RouteResult,
  RoutingProfile,
} from '@kip/shared-types';
import { ArrivalDetector } from '@kip/activity-core';
import {
  KipLocalGraphRouter,
  OfflineRoutingError,
  evaluateRouteProgress,
  type OfflineRoutingEngine,
  type OfflineRoutingGraph,
} from '@kip/routing-core';

export interface ActiveNavigationSession {
  route: RouteResult;
  destination: Coordinates;
  destinationName: string;
  remainingDistanceMeters: number;
  isOffRoute: boolean;
  arrivalState: ArrivalState;
}

/**
 * Coordinates offline route calculation, off-route detection, automatic recalculation,
 * and reliable multi-fix + dwell-time arrival confirmation.
 */
export class OfflineNavigationService {
  private engines = new Map<string, OfflineRoutingEngine>();
  private arrivalDetector: ArrivalDetector | null = null;
  private activeSession: ActiveNavigationSession | null = null;

  public registerLocalGraph(graph: OfflineRoutingGraph): void {
    this.engines.set(graph.regionId, new KipLocalGraphRouter(graph));
  }

  /**
   * Allows plugging in a verified native Valhalla Mobile bridge when Valhalla tiles
   * are installed on Android/iOS development builds.
   */
  public registerNativeValhallaEngine(regionId: string, engine: OfflineRoutingEngine): void {
    this.engines.set(regionId, engine);
  }

  public async calculateOfflineRoutes(params: {
    region: OfflineRegion;
    origin: Coordinates;
    destination: Coordinates;
    profile: RoutingProfile;
  }): Promise<RouteResult[]> {
    const { region, origin, destination, profile } = params;

    if (!region.navigationReady) {
      throw new OfflineRoutingError(
        'MISSING_ROUTING_GRAPH',
        `Region "${region.name}" is not navigation-ready. Both map tiles and routing graph data must be downloaded and verified.`,
      );
    }

    const engine = this.engines.get(region.id);
    if (!engine) {
      throw new OfflineRoutingError(
        'MISSING_ROUTING_GRAPH',
        `Routing graph for "${region.name}" is not loaded into memory.`,
      );
    }

    return engine.calculateRoutes(origin, destination, {
      profile,
      maxAlternatives: 1,
    });
  }

  public startNavigation(
    route: RouteResult,
    destination: Coordinates,
    destinationName: string,
    arrivalConfig?: Partial<ArrivalConfig>,
  ): ActiveNavigationSession {
    this.arrivalDetector = new ArrivalDetector(destination, arrivalConfig);
    this.activeSession = {
      route,
      destination,
      destinationName,
      remainingDistanceMeters: route.distanceMeters,
      isOffRoute: false,
      arrivalState: this.arrivalDetector.getState(),
    };
    return this.activeSession;
  }

  public updatePosition(sample: GpsSample): {
    session: ActiveNavigationSession | null;
    justArrived: boolean;
  } {
    if (!this.activeSession || !this.arrivalDetector) {
      return { session: null, justArrived: false };
    }

    const route = this.activeSession.route;
    const progress = evaluateRouteProgress(sample, route.geometry, 40, {
      skipStartConnector: (route.startConnectorMeters ?? 0) > 1,
      skipEndConnector: (route.endConnectorMeters ?? 0) > 1,
    });
    const arrival = this.arrivalDetector.evaluate(sample);

    this.activeSession = {
      ...this.activeSession,
      remainingDistanceMeters: progress.remainingDistanceMeters,
      isOffRoute: progress.isOffRoute,
      arrivalState: arrival.state,
    };

    return {
      session: this.activeSession,
      justArrived: arrival.justArrived,
    };
  }

  public stopNavigation(): void {
    this.activeSession = null;
    this.arrivalDetector = null;
  }

  public getActiveSession(): ActiveNavigationSession | null {
    return this.activeSession;
  }
}
