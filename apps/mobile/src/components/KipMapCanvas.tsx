import React, { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapLibreGL from '@maplibre/maplibre-react-native';
import type { BoundingBox, Coordinates, RouteResult, SavedPlace } from '@kip/shared-types';
import { useKipTheme } from '../theme/ThemeProvider';
import { BriefcaseIcon, FlagIcon, HomeIcon, NavigationIcon, PinIcon } from './KipIcons';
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
  /**
   * Change this key (for example the radius or a Fit tap) to zoom the camera so
   * the whole previewBbox (radius circle) is visible on screen.
   */
  fitBboxKey?: string | number | null;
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
  onSavedPlacePress?: (place: SavedPlace) => void;
  onWaypointPress?: (index: number) => void;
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
  fitBboxKey = null,
  cameraCenter = null,
  zoomLevel,
  recenterNonce = 0,
  resetHeadingNonce = 0,
  offlineStyleUrl,
  offlineStyle = null,
  navigationMode = false,
  onCenterChange,
  onMapTap,
  onSavedPlacePress,
  onWaypointPress,
}: KipMapCanvasProps) {
  const { colors, isDark } = useKipTheme();
  const cameraRef = useRef<MapLibreGL.CameraRef>(null);
  const styleURL =
    offlineStyleUrl ||
    (isDark ? 'https://tiles.openfreemap.org/styles/dark' : MAP_STYLE_URL);
  const resolvedStyle = offlineStyle ?? styleURL;

  // Auto-fit camera bounds to frame the full route in Route Preview
  useEffect(() => {
    if (!activeRoute || navigationMode || activeRoute.geometry.length < 2) return;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const pt of activeRoute.geometry) {
      if (pt.latitude < minLat) minLat = pt.latitude;
      if (pt.latitude > maxLat) maxLat = pt.latitude;
      if (pt.longitude < minLng) minLng = pt.longitude;
      if (pt.longitude > maxLng) maxLng = pt.longitude;
    }
    if (Number.isFinite(minLat) && Number.isFinite(maxLat) && (maxLat - minLat > 0.0005 || maxLng - minLng > 0.0005)) {
      cameraRef.current?.fitBounds(
        [maxLng, maxLat],
        [minLng, minLat],
        [110, 48, 220, 48],
        600,
      );
    }
  }, [activeRoute, navigationMode]);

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

  // Auto zoom out so the user sees the whole chosen radius, not just its center.
  // Fits only when the key changes (slider move or Fit tap), so dragging the
  // map does not fight the camera.
  const prevFitKeyRef = useRef<string | number | null>(null);
  useEffect(() => {
    if (fitBboxKey == null || !previewBbox) {
      prevFitKeyRef.current = null;
      return;
    }
    if (prevFitKeyRef.current === fitBboxKey) return;
    prevFitKeyRef.current = fitBboxKey;
    const { minLng, minLat, maxLng, maxLat } = previewBbox;
    cameraRef.current?.fitBounds(
      [maxLng, maxLat],
      [minLng, minLat],
      [56, 56, 56, 56],
      450,
    );
  }, [fitBboxKey, previewBbox]);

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
        attributionEnabled={false}
        compassEnabled={false}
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

        <MapLibreGL.UserLocation visible={!currentLocation} showsUserHeadingIndicator />

        {/* Custom KIP GPS pin so the user's position is distinct from saved pins */}
        {currentLocation ? (
          <MapLibreGL.MarkerView
            coordinate={[currentLocation.longitude, currentLocation.latitude]}
            anchor={{ x: 0.5, y: 0.5 }}
            allowOverlap
          >
            <View style={styles.gpsHalo} pointerEvents="none">
              <View
                style={[
                  styles.gpsPin,
                  { backgroundColor: colors.primary, borderColor: '#FFFFFF' },
                ]}
              >
                <NavigationIcon size={14} color={colors.onPrimary} strokeWidth={2.4} />
              </View>
            </View>
          </MapLibreGL.MarkerView>
        ) : null}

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
                ...(activeRoute?.calculatedOffline ? { lineDasharray: [2, 2] } : {}),
              }}
            />
          </MapLibreGL.ShapeSource>
        ) : null}

        {/* Custom SVG Saved Place Markers (Home / Work / Pin) */}
        {savedPlaces
          .filter((p) => !p.deletedAt)
          .slice(0, 12)
          .map((place) => (
            <MapLibreGL.MarkerView
              key={`saved-${place.id}`}
              coordinate={[place.longitude, place.latitude]}
              allowOverlap
            >
              <Pressable
                onPress={() => onSavedPlacePress?.(place)}
                style={[
                  styles.savedMarker,
                  {
                    backgroundColor:
                      place.label === 'home' || place.label === 'work'
                        ? colors.primary
                        : colors.secondary,
                  },
                ]}
              >
                {place.label === 'home' ? (
                  <HomeIcon size={13} color="#FFFFFF" />
                ) : place.label === 'work' ? (
                  <BriefcaseIcon size={13} color="#FFFFFF" />
                ) : (
                  <PinIcon size={13} color="#FFFFFF" />
                )}
              </Pressable>
            </MapLibreGL.MarkerView>
          ))}

        {/* Custom Numbered Waypoint Markers (1, 2, 3...) */}
        {waypoints.map((pt, idx) => (
          <MapLibreGL.MarkerView
            key={`wp-${idx}-${pt.latitude}-${pt.longitude}`}
            coordinate={[pt.longitude, pt.latitude]}
            allowOverlap
          >
            <Pressable
              onPress={() => onWaypointPress?.(idx)}
              style={[
                styles.waypointMarker,
                { backgroundColor: colors.primary },
              ]}
            >
              <Text style={styles.waypointText}>{idx + 1}</Text>
            </Pressable>
          </MapLibreGL.MarkerView>
        ))}

        {/* Custom Destination Flag Marker */}
        {destinationCoords ? (
          <MapLibreGL.MarkerView
            coordinate={[destinationCoords.longitude, destinationCoords.latitude]}
            allowOverlap
          >
            <View
              style={[
                styles.destMarker,
                { backgroundColor: colors.accent },
              ]}
            >
              <FlagIcon size={15} color="#FFFFFF" />
            </View>
          </MapLibreGL.MarkerView>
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
  gpsHalo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(11, 110, 79, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsPin: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  savedMarker: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waypointMarker: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waypointText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  destMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
