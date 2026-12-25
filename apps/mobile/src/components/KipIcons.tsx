import React from 'react';
import Svg, { Circle, Line, Path, Polyline, Polygon, Rect } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  /** Renders a crisp filled SF-Symbol-inspired variant (ideal for active tab bar states). */
  filled?: boolean;
}

/* -------------------------------------------------------------------------- */
/*  Tab Bar Primary Icons (Outline + Filled Variants)                         */
/* -------------------------------------------------------------------------- */

export function MapIcon({
  size = 22,
  color = '#F3F7F5',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  if (filled) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Polygon
          points="3 6.2 8.7 3.2 8.7 18.2 3 21.2"
          fill={color}
          fillOpacity={0.92}
          stroke={color}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
        <Polygon
          points="10.2 3.6 13.8 5.4 13.8 20.4 10.2 18.6"
          fill={color}
          fillOpacity={0.55}
          stroke={color}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
        <Polygon
          points="15.3 5.8 21 2.8 21 17.8 15.3 20.8"
          fill={color}
          fillOpacity={0.92}
          stroke={color}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="9" y1="3" x2="9" y2="18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="15" y1="6" x2="15" y2="21" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function CompassIcon({
  size = 22,
  color = '#F3F7F5',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  if (filled) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="9.5" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={strokeWidth} />
        <Polygon
          points="16.4 7.6 14.1 14.1 7.6 16.4 9.9 9.9 16.4 7.6"
          fill={color}
          stroke={color}
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.5" stroke={color} strokeWidth={strokeWidth} />
      <Polygon
        points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function RecordIcon({
  size = 22,
  color = '#F3F7F5',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  if (filled) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="9.5" fill={color} fillOpacity={0.22} stroke={color} strokeWidth={strokeWidth} />
        <Circle cx="12" cy="12" r="5.2" fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.5" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="12" cy="12" r="4" fill={color} />
    </Svg>
  );
}

export function ActivityIcon({
  size = 22,
  color = '#F3F7F5',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  if (filled) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill={color} fillOpacity={0.2} stroke={color} strokeWidth={strokeWidth} />
        <Polyline
          points="5.5 12.5 8.5 12.5 10.6 7.5 13.6 16.5 15.8 12.5 18.5 12.5"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="22 12 18 12 15 20 9 4 6 12 2 12"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SparkleAiIcon({
  size = 22,
  color = '#F3F7F5',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  if (filled) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 2.4L14.5 9.5L21.6 12L14.5 14.5L12 21.6L9.5 14.5L2.4 12L9.5 9.5L12 2.4Z"
          fill={color}
          stroke={color}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
        <Circle cx="18.8" cy="5.2" r="1.4" fill={color} />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5L14.4 9.6L21.5 12L14.4 14.4L12 21.5L9.6 14.4L2.5 12L9.6 9.6L12 2.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function UserIcon({
  size = 22,
  color = '#F3F7F5',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  if (filled) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="8" r="4.2" fill={color} />
        <Path
          d="M4.2 20.5C4.2 16.6 7.6 14.2 12 14.2C16.4 14.2 19.8 16.6 19.8 20.5C19.8 21.1 19.3 21.5 18.7 21.5H5.3C4.7 21.5 4.2 21.1 4.2 20.5Z"
          fill={color}
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={strokeWidth} />
      <Path
        d="M4.5 20.5C4.5 16.9 7.8 14.5 12 14.5C16.2 14.5 19.5 16.9 19.5 20.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  Navigation, Map & Telemetry Icons                                         */
/* -------------------------------------------------------------------------- */

export function SearchIcon({ size = 18, color = '#8FA6AD', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth={strokeWidth} />
      <Line
        x1="20"
        y1="20"
        x2="16.2"
        y2="16.2"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function NavigationIcon({
  size = 18,
  color = '#A6E8CF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="3 11 21 3 13 21 11 13 3 11"
        fill={filled ? color : 'none'}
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
  color = '#A6E8CF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 21C12 21 19 15.2 19 10A7 7 0 1 0 5 10C5 15.2 12 21 12 21Z"
        fill={filled ? color : 'none'}
        fillOpacity={filled ? 0.25 : 0}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="10" r="2.5" fill={filled ? color : 'none'} stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}

export function GpsIcon({ size = 18, color = '#A6E8CF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="5" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="12" cy="12" r="1.6" fill={color} />
      <Line x1="12" y1="2.2" x2="12" y2="5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="12" y1="19" x2="12" y2="21.8" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="2.2" y1="12" x2="5" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="19" y1="12" x2="21.8" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function WifiOffIcon({ size = 16, color = '#F0C987', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="2.5" y1="2.5" x2="21.5" y2="21.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M8.5 16.5a5 5 0 0 1 7 0" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M5 12.86a10 10 0 0 1 5.17-2.69" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Circle cx="12" cy="20" r="1.2" fill={color} />
    </Svg>
  );
}

export function LayersIcon({ size = 18, color = '#F3F7F5', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polygon
        points="12 3 21 7.8 12 12.6 3 7.8 12 3"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Polyline
        points="3 12.3 12 17.1 21 12.3"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Polyline
        points="3 16.8 12 21.5 21 16.8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function RouteIcon({ size = 18, color = '#A6E8CF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="6" cy="19" r="2.8" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="18" cy="5" r="2.8" stroke={color} strokeWidth={strokeWidth} />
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

export function ClockIcon({ size = 18, color = '#8FA6AD', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.2" stroke={color} strokeWidth={strokeWidth} />
      <Polyline
        points="12 7 12 12.2 15.6 14.2"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function FlameIcon({ size = 18, color = '#F0C987', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12.2 2.8C12.2 2.8 17.5 6.8 17.5 12.5C17.5 16.5 14.9 20.5 12 20.5C9.1 20.5 6.5 17.8 6.5 14C6.5 11.4 8 9.2 9.4 7.8C9.4 10.2 10.7 11 11.4 11C10.9 8.2 12.2 2.8 12.2 2.8Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function MountainIcon({ size = 18, color = '#A6E8CF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="2.5 19 9.5 6.5 14.2 14.2 17 10.2 21.5 19 2.5 19"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/* -------------------------------------------------------------------------- */
/*  System, Settings & Action Icons                                           */
/* -------------------------------------------------------------------------- */

export function ShieldIcon({
  size = 18,
  color = '#A6E8CF',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 2.5L4.5 5.8V11.5C4.5 16.4 7.7 20.6 12 22C16.3 20.6 19.5 16.4 19.5 11.5V5.8L12 2.5Z"
        fill={filled ? color : 'none'}
        fillOpacity={filled ? 0.2 : 0}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function DownloadIcon({ size = 18, color = '#A6E8CF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Polyline
        points="7 10 12 15 17 10"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="12" y1="15" x2="12" y2="3" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function CpuIcon({ size = 18, color = '#A6E8CF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="6" y="6" width="12" height="12" rx="2.2" stroke={color} strokeWidth={strokeWidth} />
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

export function SettingsIcon({ size = 18, color = '#F3F7F5', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="3.2" stroke={color} strokeWidth={strokeWidth} />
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

export function BellIcon({ size = 18, color = '#F3F7F5', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M18 8.5A6 6 0 0 0 6 8.5C6 15 3.5 16.8 3.5 16.8H20.5C20.5 16.8 18 15 18 8.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M13.8 20.5A2 2 0 0 1 10.2 20.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function RefreshIcon({ size = 18, color = '#F3F7F5', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="21 4.5 21 10 15.5 10"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M20.2 14.5A8.5 8.5 0 1 1 18.4 6.8L21 10"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function SunIcon({ size = 18, color = '#F0C987', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="4.2" stroke={color} strokeWidth={strokeWidth} />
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

export function MoonIcon({ size = 18, color = '#A6E8CF', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20.4 14.5A8.2 8.2 0 1 1 9.5 3.6A6.6 6.6 0 0 0 20.4 14.5Z"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChevronRightIcon({ size = 16, color = '#738D96', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="9 6 15 12 9 18"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function ChevronDownIcon({ size = 16, color = '#738D96', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="6 9 12 15 18 9"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CloseIcon({ size = 16, color = '#8FA6AD', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="6.5" y1="6.5" x2="17.5" y2="17.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="17.5" y1="6.5" x2="6.5" y2="17.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function ArrowUpIcon({ size = 18, color = '#0B1418', strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="12" y1="19" x2="12" y2="5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polyline
        points="6.5 10.5 12 5 17.5 10.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PlayIcon({ size = 20, color = '#0B1418' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7.2 4.8C6.5 4.4 5.6 4.9 5.6 5.7V18.3C5.6 19.1 6.5 19.6 7.2 19.2L18.6 12.9C19.3 12.5 19.3 11.5 18.6 11.1L7.2 4.8Z"
        fill={color}
      />
    </Svg>
  );
}

export function PauseIcon({ size = 20, color = '#F3F7F5' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="6" y="4.5" width="4.2" height="15" rx="1.4" fill={color} />
      <Rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" fill={color} />
    </Svg>
  );
}

export function StopIcon({ size = 18, color = '#0B1418' }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="5.2" y="5.2" width="13.6" height="13.6" rx="2.8" fill={color} />
    </Svg>
  );
}

export function SendIcon({ size = 18, color = '#0B1418', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="21" y1="3" x2="11" y2="13" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Polygon
        points="21 3 14.8 21 11 13 3 9.2 21 3"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PlusIcon({ size = 18, color = '#0B1418', strokeWidth = 2.0 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="12" y1="5" x2="12" y2="19" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function CheckIcon({ size = 16, color = '#5CD6A4', strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="5 12.5 10 17.5 19.5 7"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function CheckCircleIcon({
  size = 16,
  color = '#5CD6A4',
  strokeWidth = 2.0,
  filled = false,
}: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle
        cx="12"
        cy="12"
        r="9.5"
        fill={filled ? color : 'none'}
        fillOpacity={filled ? 0.2 : 0}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      <Polyline
        points="8.5 12.5 11 15 16 9.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
