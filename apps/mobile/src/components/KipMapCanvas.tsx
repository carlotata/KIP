import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapLibreGL from '@maplibre/maplibre-react-native';
import type { BoundingBox, Coordinates, RouteResult, SavedPlace } from '@kip/shared-types';
import { useKipTheme } from '../theme/ThemeProvider';
import { MAP_STYLE_URL } from '../config/mapStyle';

// OpenFreeMap vector tiles require no proprietary token
MapLibreGL.setAccessToken(null);

export interface KipMapCanvasProps {
  currentLocation: Coordinates | null;
  destinationCoords?: Coordinates | null;
  /** Optional multi-pin waypoints rendered as distinct stops on the map. */
  waypoints?: Coordinates[];
  savedPlaces?: SavedPlace[];
  activeRoute?: RouteResult | null;
  /** Optional bounding box drawn live on the map when framing a radius download. */
  previewBbox?: BoundingBox | null;
  /** Optional initial/explicit camera target coordinates. */
  cameraCenter?: Coordinates | null;
  zoomLevel?: number;
  recenterNonce?: number;
  /** Increment to reset bearing/pitch to 0 (North-up 2D) and center on user. */
  resetHeadingNonce?: number;
  offlineStyleUrl?: string | null;
  /** Style JSON loaded from the device for a downloaded region. */
  offlineStyle?: Record<string, unknown> | null;
  /** Active turn-by-turn navigation mode (tilts camera 3D & zooms in like Google Maps). */
  navigationMode?: boolean;
  /** Fires when user finishes panning/dragging the map with the new center coordinates. */
  onCenterChange?: (center: Coordinates) => void;
  /** Fires when user taps a point on the map (e.g. to pick a destination directly). */
  onMapTap?: (coords: Coordinates) => void;
}

/**
 * Light-mode interactive MapLibre vector map viewport.
 * Supports dragging to frame an offline radius pack, tapping to pick a destination,
 * and drawing Current Location -> Destination A* route geometry.
 */
export function KipMapCanvas({
  currentLocation,
  destinationCoords,
  waypoints = [],
  savedPlaces = [],
  activeRoute = null,
  previewBbox = null,
  cameraCenter = null,
  zoomLevel,
  recenterNonce = 0,
  resetHeadingNonce = 0,
  offlineStyleUrl,
  offlineStyle = null,
  navigationMode = false,
  onCenterChange,
  onMapTap,
}: KipMapCanvasProps) {
  const { colors, isDark } = useKipTheme();
  const cameraRef = useRef<MapLibreGL.CameraRef>(null);
  const styleURL =
    offlineStyleUrl ||
    (isDark ? 'https://tiles.openfreemap.org/styles/dark' : MAP_STYLE_URL);
  const resolvedStyle = offlineStyle ?? styleURL;

  const resolvedCenter = useMemo<[number, number]>(() => {
    const target = cameraCenter ?? currentLocation;
    if (target) {
      return [target.longitude, target.latitude];
    }
    return [0, 20];
  }, [cameraCenter, currentLocation]);

  const resolvedZoom =
    zoomLevel ?? (cameraCenter || currentLocation ? 13 : 2);

  // Keep a ref to the latest center so recenterNonce / zoomLevel effects can
  // fly the camera without re-triggering whenever the user drags or zooms.
  const latestCenterRef = useRef<[number, number]>(resolvedCenter);
  latestCenterRef.current = resolvedCenter;

  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    cameraRef.current?.setCamera({
      centerCoordinate: latestCenterRef.current,
      zoomLevel: navigationMode ? 16.5 : resolvedZoom,
      pitch: navigationMode ? 50 : 0,
      animationMode: 'flyTo',
      animationDuration: 600,
    });
  }, [recenterNonce, navigationMode]);

  useEffect(() => {
    if (resetHeadingNonce === 0) return;
    cameraRef.current?.setCamera({
      centerCoordinate: latestCenterRef.current,
      zoomLevel: 15,
      heading: 0,
      pitch: 0,
      animationMode: 'flyTo',
      animationDuration: 500,
    });
  }, [resetHeadingNonce]);

  const prevZoomRef = useRef<number | undefined>(zoomLevel);
  useEffect(() => {
    if (zoomLevel == null || prevZoomRef.current === zoomLevel) return;
    prevZoomRef.current = zoomLevel;
    cameraRef.current?.setCamera({
      zoomLevel,
      animationMode: 'easeTo',
      animationDuration: 350,
    });
  }, [zoomLevel]);

  const bboxGeoJson = useMemo(() => {
    if (!previewBbox) return null;
    const { minLng, minLat, maxLng, maxLat } = previewBbox;
    return {
      type: 'Feature' as const,
      properties: {},
      geometry: {
        type: 'Polygon' as const,
        coordinates: [
          [
            [minLng, minLat],
            [maxLng, minLat],
            [maxLng, maxLat],
            [minLng, maxLat],
            [minLng, minLat],
          ],
        ],
      },
    };
  }, [previewBbox]);

  const routeGeoJson = useMemo(() => {
    if (!activeRoute || activeRoute.geometry.length < 2) return null;
    return {
      type: 'Feature' as const,
      properties: { profile: activeRoute.profile },
      geometry: {
        type: 'LineString' as const,
        coordinates: activeRoute.geometry.map((pt) => [pt.longitude, pt.latitude]),
      },
    };
  }, [activeRoute]);

  const destinationGeoJson = useMemo(() => {
    if (!destinationCoords) return null;
    return {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          id: 'kip-dest-pin',
          properties: {},
          geometry: {
            type: 'Point' as const,
            coordinates: [destinationCoords.longitude, destinationCoords.latitude],
          },
        },
      ],
    };
  }, [destinationCoords]);

  const waypointsGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: waypoints.map((pt, idx) => ({
        type: 'Feature' as const,
        id: `kip-wp-${idx}`,
        properties: { index: idx + 1 },
        geometry: {
          type: 'Point' as const,
          coordinates: [pt.longitude, pt.latitude],
        },
      })),
    }),
    [waypoints],
  );

  const savedPlacesGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: savedPlaces
        .filter((p) => !p.deletedAt)
        .map((p) => ({
          type: 'Feature' as const,
          id: p.id,
          properties: { name: p.name },
          geometry: {
            type: 'Point' as const,
            coordinates: [p.longitude, p.latitude],
          },
        })),
    }),
    [savedPlaces],
  );

  const extractCenter = (feature: unknown) => {
    if (!onCenterChange || !feature || typeof feature !== 'object') return;
    const geom = (feature as { geometry?: { coordinates?: unknown } }).geometry;
    const coords = geom?.coordinates;
    if (
      Array.isArray(coords) &&
      typeof coords[0] === 'number' &&
      typeof coords[1] === 'number'
    ) {
      onCenterChange({
        longitude: Number(coords[0].toFixed(5)),
        latitude: Number(coords[1].toFixed(5)),
      });
    }
  };

  const handlePress = (feature: unknown) => {
    if (!onMapTap || !feature || typeof feature !== 'object') return;
    const geom = (feature as { geometry?: { coordinates?: unknown } }).geometry;
    const coords = geom?.coordinates;
    if (
      Array.isArray(coords) &&
      typeof coords[0] === 'number' &&
      typeof coords[1] === 'number'
    ) {
      onMapTap({
        longitude: Number(coords[0].toFixed(5)),
        latitude: Number(coords[1].toFixed(5)),
      });
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <MapLibreGL.MapView
        style={styles.map}
        mapStyle={resolvedStyle}
        logoEnabled={false}
        attributionEnabled
        compassEnabled
        compassViewPosition={1}
        compassViewMargins={{ x: 16, y: 124 }}
        pitchEnabled
        rotateEnabled
        onRegionDidChange={extractCenter}
        onPress={handlePress}
      >
        <MapLibreGL.Camera
          ref={cameraRef}
          defaultSettings={{
            centerCoordinate: resolvedCenter,
            zoomLevel: resolvedZoom,
          }}
          followUserLocation={navigationMode}
          followUserMode={
            navigationMode
              ? MapLibreGL.UserTrackingMode.FollowWithCourse
              : MapLibreGL.UserTrackingMode.Follow
          }
          followZoomLevel={16.5}
          followPitch={50}
        />

        <MapLibreGL.UserLocation visible showsUserHeadingIndicator />

        {bboxGeoJson ? (
          <MapLibreGL.ShapeSource id="kip-download-bbox" shape={bboxGeoJson}>
            <MapLibreGL.FillLayer
              id="kip-download-bbox-fill"
              style={{
                fillColor: colors.primary,
                fillOpacity: 0.1,
              }}
            />
            <MapLibreGL.LineLayer
              id="kip-download-bbox-stroke"
              style={{
                lineColor: colors.primary,
                lineWidth: 2.5,
                lineDasharray: [3, 2],
              }}
            />
          </MapLibreGL.ShapeSource>
        ) : null}

        {routeGeoJson ? (
          <MapLibreGL.ShapeSource id="kip-active-route" shape={routeGeoJson}>
            <MapLibreGL.LineLayer
              id="kip-active-route-casing"
              style={{
                lineColor: '#FFFFFF',
                lineWidth: 9,
                lineCap: 'round',
                lineJoin: 'round',
                lineOpacity: 0.92,
              }}
            />
            <MapLibreGL.LineLayer
              id="kip-active-route-line"
              style={{
                lineColor: colors.primary,
                lineWidth: 5.5,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
          </MapLibreGL.ShapeSource>
        ) : null}

        {savedPlacesGeoJson.features.length > 0 ? (
          <MapLibreGL.ShapeSource id="kip-saved-places" shape={savedPlacesGeoJson}>
            <MapLibreGL.CircleLayer
              id="kip-saved-places-pins"
              style={{
                circleRadius: 6,
                circleColor: colors.secondary,
                circleStrokeWidth: 2,
                circleStrokeColor: '#FFFFFF',
              }}
            />
          </MapLibreGL.ShapeSource>
        ) : null}

        {waypointsGeoJson.features.length > 0 ? (
          <MapLibreGL.ShapeSource id="kip-waypoints-source" shape={waypointsGeoJson}>
            <MapLibreGL.CircleLayer
              id="kip-waypoints-circles"
              style={{
                circleRadius: 7,
                circleColor: colors.primary,
                circleStrokeWidth: 2.5,
                circleStrokeColor: '#FFFFFF',
              }}
            />
          </MapLibreGL.ShapeSource>
        ) : null}

        {destinationGeoJson ? (
          <MapLibreGL.ShapeSource id="kip-dest-source" shape={destinationGeoJson}>
            <MapLibreGL.CircleLayer
              id="kip-dest-pin-circle"
              style={{
                circleRadius: 8,
                circleColor: colors.accent,
                circleStrokeWidth: 2.5,
                circleStrokeColor: '#FFFFFF',
              }}
            />
          </MapLibreGL.ShapeSource>
        ) : null}
      </MapLibreGL.MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
  },
  map: {
    flex: 1,
  },
});
