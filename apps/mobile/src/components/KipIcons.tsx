import React from 'react';
import Svg, { Circle, Line, Path, Polyline, Polygon, Rect } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** Renders a rich KIP duotone/filled instrument variant (used for active tabs & badges). */
  filled?: boolean;
}

/* -------------------------------------------------------------------------- */
/*  Custom KIP Trail-Instrument Primary Icons (Duotone + Precision Geometry)  */
/* -------------------------------------------------------------------------- */

/** Folded topographic trail map with contour curve & waypoint dot. */
export function MapIcon({
  size = 22,
  color = '#EBF3EF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="2.8 6 8.8 3.2 15.2 6 21.2 3.2 21.2 18 15.2 20.8 8.8 18 2.8 20.8"
        fill={color}
        fillOpacity={filled ? 0.24 : 0.08}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <Line x1="8.8" y1="3.4" x2="8.8" y2="17.8" stroke={color} strokeWidth={strokeWidth * 0.85} />
      <Line x1="15.2" y1="6.2" x2="15.2" y2="20.6" stroke={color} strokeWidth={strokeWidth * 0.85} />
      <Path
        d="M5.2 14.5C6.8 11.8 10.6 12.2 12 9.8C13.3 7.6 16.5 9.2 18.6 7.4"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeDasharray={filled ? undefined : '2.2 2'}
      />
      <Circle cx="18.6" cy="7.4" r="1.7" fill={color} />
    </Svg>
  );
}

/** Field compass with cardinal degree ticks and duotone needle. */
export function CompassIcon({
  size = 22,
  color = '#EBF3EF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx="12"
        cy="12"
        r="9.4"
        fill={color}
        fillOpacity={filled ? 0.22 : 0.07}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Line x1="12" y1="2.8" x2="12" y2="4.6" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1="12" y1="19.4" x2="12" y2="21.2" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1="2.8" y1="12" x2="4.6" y2="12" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Line x1="19.4" y1="12" x2="21.2" y2="12" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Polygon
        points="16.2 7.8 13.7 13.7 7.8 16.2 10.3 10.3"
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="12" r="1.2" fill={filled ? '#003826' : color} />
    </Svg>
  );
}

/** Tactile GPS telemetry beacon / record shutter with outer pulse ring. */
export function RecordIcon({
  size = 22,
  color = '#EBF3EF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx="12"
        cy="12"
        r="9.2"
        fill={color}
        fillOpacity={filled ? 0.22 : 0.07}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Circle
        cx="12"
        cy="12"
        r="6.2"
        stroke={color}
        strokeOpacity={0.45}
        strokeWidth={1.2}
        strokeDasharray="2.5 2.5"
      />
      <Circle cx="12" cy="12" r={filled ? 4.8 : 3.8} fill={color} />
    </Svg>
  );
}

/** Expedition logbook / elevation pulse chart inside a cartridge frame. */
export function ActivityIcon({
  size = 22,
  color = '#EBF3EF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="2.8"
        y="3.2"
        width="18.4"
        height="17.6"
        rx="4.8"
        fill={color}
        fillOpacity={filled ? 0.22 : 0.07}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Polyline
        points="5.4 13.5 8.6 13.5 10.6 8.2 13.4 15.8 15.6 11.4 18.6 11.4"
        stroke={color}
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** KIP On-Device Neural Core star-diamond with orbital node. */
export function SparkleAiIcon({
  size = 22,
  color = '#EBF3EF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M11.5 2.5L13.9 9.1L20.5 11.5L13.9 13.9L11.5 20.5L9.1 13.9L2.5 11.5L9.1 9.1L11.5 2.5Z"
        fill={color}
        fillOpacity={filled ? 0.92 : 0.14}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <Circle cx="18.6" cy="5.4" r="1.8" fill={color} />
      <Circle cx="19.2" cy="18.6" r="1.2" fill={color} fillOpacity={0.75} />
    </Svg>
  );
}

/** Explorer badge profile icon inside tactile visor silhouette. */
export function UserIcon({
  size = 22,
  color = '#EBF3EF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx="12"
        cy="8.2"
        r="3.9"
        fill={color}
        fillOpacity={filled ? 0.92 : 0.14}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Path
        d="M4.4 20.2C4.8 16.5 7.9 14.2 12 14.2C16.1 14.2 19.2 16.5 19.6 20.2C19.7 20.8 19.2 21.2 18.6 21.2H5.4C4.8 21.2 4.3 20.8 4.4 20.2Z"
        fill={color}
        fillOpacity={filled ? 0.92 : 0.12}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Navigation, Map & Telemetry Custom Instrument Icons                       */
/* -------------------------------------------------------------------------- */

export function SearchIcon({ size = 18, color = '#9EB1A8', strokeWidth = 2.1 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="10.8" cy="10.8" r="6.8" fill={color} fillOpacity={0.1} stroke={color} strokeWidth={strokeWidth} />
      <Line x1="20.2" y1="20.2" x2="15.8" y2="15.8" stroke={color} strokeWidth={strokeWidth + 0.3} strokeLinecap="round" />
    </Svg>
  );
}

export function NavigationIcon({
  size = 18,
  color = '#7EE2BA',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="3.2 11 20.8 3.2 13 20.8 11 13 3.2 11"
        fill={color}
        fillOpacity={filled ? 0.92 : 0.15}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PinIcon({
  size = 18,
  color = '#7EE2BA',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 21.2C12 21.2 18.8 15.3 18.8 10A6.8 6.8 0 1 0 5.2 10C5.2 15.3 12 21.2 12 21.2Z"
        fill={color}
        fillOpacity={filled ? 0.28 : 0.1}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="10" r="2.5" fill={filled ? color : 'none'} stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function GpsIcon({ size = 18, color = '#7EE2BA', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="5.4" fill={color} fillOpacity={0.14} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="12" cy="12" r="1.9" fill={color} />
      <Line x1="12" y1="2.2" x2="12" y2="5.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="12" y1="18.8" x2="12" y2="21.8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="2.2" y1="12" x2="5.2" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="18.8" y1="12" x2="21.8" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function WifiOffIcon({ size = 16, color = '#FF9F5A', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="2.8" y1="2.8" x2="21.2" y2="21.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M8.5 16.5a5 5 0 0 1 7 0" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M5 12.86a10 10 0 0 1 5.17-2.69" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Circle cx="12" cy="20" r="1.4" fill={color} />
    </Svg>
  );
}

export function LayersIcon({ size = 18, color = '#EBF3EF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="12 3 21 7.6 12 12.2 3 7.6 12 3"
        fill={color}
        fillOpacity={0.22}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
      <Polyline points="3 12.3 12 16.9 21 12.3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="3 16.8 12 21.4 21 16.8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function RouteIcon({ size = 18, color = '#7EE2BA', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="6" cy="19" r="2.8" fill={color} fillOpacity={0.25} stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="18" cy="5" r="2.8" fill={color} stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M9 19H15.5C17.4 19 19 17.4 19 15.5C19 13.6 17.4 12 15.5 12H8.5C6.6 12 5 10.4 5 8.5C5 6.6 6.6 5 8.5 5H15"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ClockIcon({ size = 18, color = '#9EB1A8', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.2" fill={color} fillOpacity={0.1} stroke={color} strokeWidth={strokeWidth} />
      <Polyline points="12 7 12 12.2 15.6 14.2" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function FlameIcon({ size = 18, color = '#FF9F5A', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12.2 2.8C12.2 2.8 17.5 6.8 17.5 12.5C17.5 16.5 14.9 20.5 12 20.5C9.1 20.5 6.5 17.8 6.5 14C6.5 11.4 8 9.2 9.4 7.8C9.4 10.2 10.7 11 11.4 11C10.9 8.2 12.2 2.8 12.2 2.8Z"
        fill={color}
        fillOpacity={0.22}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function MountainIcon({ size = 18, color = '#7EE2BA', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="2.5 19 9.5 6.5 14.2 14.2 17 10.2 21.5 19"
        fill={color}
        fillOpacity={0.2}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  System, Notifications, Updates & Action Icons                             */
/* -------------------------------------------------------------------------- */

export function ShieldIcon({
  size = 18,
  color = '#7EE2BA',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5L4.5 5.8V11.5C4.5 16.4 7.7 20.6 12 22C16.3 20.6 19.5 16.4 19.5 11.5V5.8L12 2.5Z"
        fill={color}
        fillOpacity={filled ? 0.28 : 0.12}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Polyline points="9 12.2 11.2 14.4 15.4 9.8" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function DownloadIcon({ size = 18, color = '#7EE2BA', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Polyline points="7 10 12 15 17 10" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="12" y1="15" x2="12" y2="3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

/** Custom KIP App Update / Cartridge Upgrade icon. */
export function UpdateIcon({ size = 18, color = '#FFFFFF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect
        x="4"
        y="3"
        width="16"
        height="18"
        rx="3.5"
        fill={color}
        fillOpacity={0.18}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Line x1="12" y1="15.5" x2="12" y2="8.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polyline points="8.8 11.4 12 8.2 15.2 11.4" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="8" y1="18" x2="16" y2="18" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

export function CpuIcon({ size = 18, color = '#7EE2BA', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="6" y="6" width="12" height="12" rx="2.4" fill={color} fillOpacity={0.18} stroke={color} strokeWidth={strokeWidth} />
      <Rect x="9.5" y="9.5" width="5" height="5" rx="1" fill={color} />
      <Line x1="9" y1="2.2" x2="9" y2="6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="15" y1="2.2" x2="15" y2="6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="9" y1="18" x2="9" y2="21.8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="15" y1="18" x2="15" y2="21.8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="2.2" y1="9" x2="6" y2="9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="2.2" y1="15" x2="6" y2="15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="18" y1="9" x2="21.8" y2="9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="18" y1="15" x2="21.8" y2="15" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function SettingsIcon({ size = 18, color = '#EBF3EF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3.2" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function BellIcon({ size = 18, color = '#EBF3EF', strokeWidth = 2.0, filled = false }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M18 8.5A6 6 0 0 0 6 8.5C6 15 3.5 16.8 3.5 16.8H20.5C20.5 16.8 18 15 18 8.5Z"
        fill={color}
        fillOpacity={filled ? 0.3 : 0.14}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M13.8 20.5A2 2 0 0 1 10.2 20.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function TrashIcon({ size = 16, color = '#FFB4AB', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="3.5 6 5.5 6 20.5 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M18.5 6L17.6 19.2A2 2 0 0 1 15.6 21H8.4A2 2 0 0 1 6.4 19.2L5.5 6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M9 6V4.2A1.2 1.2 0 0 1 10.2 3H13.8A1.2 1.2 0 0 1 15 4.2V6" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function RefreshIcon({ size = 18, color = '#EBF3EF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="21 4.5 21 10 15.5 10" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M20.2 14.5A8.5 8.5 0 1 1 18.4 6.8L21 10" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function SunIcon({ size = 18, color = '#FF9F5A', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="4.2" fill={color} fillOpacity={0.25} stroke={color} strokeWidth={strokeWidth} />
      <Line x1="12" y1="2.5" x2="12" y2="4.8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="12" y1="19.2" x2="12" y2="21.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="2.5" y1="12" x2="4.8" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="19.2" y1="12" x2="21.5" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="5.3" y1="5.3" x2="6.9" y2="6.9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="17.1" y1="17.1" x2="18.7" y2="18.7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="18.7" y1="5.3" x2="17.1" y2="6.9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="6.9" y1="17.1" x2="5.3" y2="18.7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function MoonIcon({ size = 18, color = '#7EE2BA', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20.4 14.5A8.2 8.2 0 1 1 9.5 3.6A6.6 6.6 0 0 0 20.4 14.5Z"
        fill={color}
        fillOpacity={0.22}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChevronRightIcon({ size = 16, color = '#73877E', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="9 6 15 12 9 18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function ChevronDownIcon({ size = 16, color = '#73877E', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="6 9 12 15 18 9" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function CloseIcon({ size = 16, color = '#9EB1A8', strokeWidth = 2.1 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="6.5" y1="6.5" x2="17.5" y2="17.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="17.5" y1="6.5" x2="6.5" y2="17.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function ArrowUpIcon({ size = 18, color = '#003826', strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="12" y1="19" x2="12" y2="5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polyline points="6.5 10.5 12 5 17.5 10.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function PlayIcon({ size = 20, color = '#003826' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M7.2 4.8C6.5 4.4 5.6 4.9 5.6 5.7V18.3C5.6 19.1 6.5 19.6 7.2 19.2L18.6 12.9C19.3 12.5 19.3 11.5 18.6 11.1L7.2 4.8Z" fill={color} />
    </Svg>
  );
}

export function PauseIcon({ size = 20, color = '#EBF3EF' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="6" y="4.5" width="4.2" height="15" rx="1.4" fill={color} />
      <Rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" fill={color} />
    </Svg>
  );
}

export function StopIcon({ size = 18, color = '#003826' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="5.2" y="5.2" width="13.6" height="13.6" rx="2.8" fill={color} />
    </Svg>
  );
}

export function SendIcon({ size = 18, color = '#003826', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="21" y1="3" x2="11" y2="13" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polygon points="21 3 14.8 21 11 13 3 9.2 21 3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function PlusIcon({ size = 18, color = '#003826', strokeWidth = 2.1 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="12" y1="5" x2="12" y2="19" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function CheckIcon({ size = 16, color = '#6AE0A8', strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="5 12.5 10 17.5 19.5 7" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function CheckCircleIcon({
  size = 16,
  color = '#6AE0A8',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.5" fill={color} fillOpacity={filled ? 0.24 : 0.08} stroke={color} strokeWidth={strokeWidth} />
      <Polyline points="8.5 12.5 11 15 16 9.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
