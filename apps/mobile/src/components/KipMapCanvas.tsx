import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import MapLibreGL from '@maplibre/maplibre-react-native';
import type { Coordinates, RouteResult, SavedPlace } from '@kip/shared-types';
import { useKipTheme } from '../theme/ThemeProvider';

// No proprietary Mapbox token required for OpenFreeMap / self-hosted MapLibre vector styles
MapLibreGL.setAccessToken(null);

const DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
const LIGHT_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

export interface KipMapCanvasProps {
  currentLocation: Coordinates | null;
  savedPlaces: SavedPlace[];
  activeRoute: RouteResult | null;
  recenterNonce: number;
  offlineStyleUrl?: string | null;
}

/**
 * Interactive native MapLibre vector map viewport.
 * Supports pinch-to-zoom, pan, compass rotation, live GPS puck, GeoJSON route overlay,
 * and saved-place pins. Uses OpenFreeMap OSM vector styles when online and locally
 * cached/downloaded offline packs when available.
 */
export function KipMapCanvas({
  currentLocation,
  savedPlaces,
  activeRoute,
  recenterNonce,
  offlineStyleUrl,
}: KipMapCanvasProps) {
  const { colors, isDark } = useKipTheme();

  const styleURL = offlineStyleUrl || (isDark ? DARK_STYLE_URL : LIGHT_STYLE_URL);

  // Default fallback center (Manila / SEA) until first GPS fix arrives
  const centerCoordinate = useMemo<[number, number]>(() => {
    if (currentLocation) {
      return [currentLocation.longitude, currentLocation.latitude];
    }
    return [120.9842, 14.5995];
  }, [currentLocation, recenterNonce]);

  const savedPlacesGeoJson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: savedPlaces
        .filter((p) => !p.deletedAt)
        .map((p) => ({
          type: 'Feature' as const,
          id: p.id,
          properties: { name: p.name, label: p.label },
          geometry: {
            type: 'Point' as const,
            coordinates: [p.longitude, p.latitude],
          },
        })),
    }),
    [savedPlaces],
  );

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

  return (
    <View style={[styles.container, { backgroundColor: colors.primary }]}>
      <MapLibreGL.MapView
        style={styles.map}
        mapStyle={styleURL}
        logoEnabled={false}
        attributionEnabled={false}
        compassEnabled={false}
        pitchEnabled={false}
        rotateEnabled
      >
        <MapLibreGL.Camera
          key={`cam-${recenterNonce}`}
          zoomLevel={currentLocation ? 15 : 11}
          centerCoordinate={centerCoordinate}
          animationMode="flyTo"
          animationDuration={750}
        />

        <MapLibreGL.UserLocation visible showsUserHeadingIndicator />

        {routeGeoJson ? (
          <MapLibreGL.ShapeSource id="kip-active-route" shape={routeGeoJson}>
            <MapLibreGL.LineLayer
              id="kip-active-route-line"
              style={{
                lineColor: colors.secondary,
                lineWidth: 5,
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
                circleRadius: 7,
                circleColor: colors.accent,
                circleStrokeWidth: 2.5,
                circleStrokeColor: colors.background,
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
