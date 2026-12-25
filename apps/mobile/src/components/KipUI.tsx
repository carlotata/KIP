import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type Insets,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKipTheme } from '../theme/ThemeProvider';
import {
  KIP_HAIRLINE,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../theme/tokens';
import { ChevronRightIcon } from './KipIcons';

export type KipHapticKind = 'selection' | 'light' | 'medium' | 'none';

function fireHaptic(kind: KipHapticKind) {
  if (kind === 'none') return;
  try {
    if (kind === 'selection') {
      void Haptics.selectionAsync();
    } else if (kind === 'light') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else if (kind === 'medium') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  } catch {
    // Haptics gracefully no-op on unsupported simulators/environments
  }
}

/* -------------------------------------------------------------------------- */
/*  TactilePressable (Spring Press-Scale + Reduce Motion Fallback)            */
/* -------------------------------------------------------------------------- */

export interface TactilePressableProps {
  children: React.ReactNode;
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  scaleTo?: number;
  haptic?: KipHapticKind;
  hitSlop?: number | Insets;
  accessibilityRole?: 'button' | 'link' | 'tab' | 'menuitem' | 'switch' | 'radio';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: {
    disabled?: boolean;
    selected?: boolean;
    busy?: boolean;
    checked?: boolean;
  };
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function TactilePressable({
  children,
  onPress,
  onLongPress,
  disabled = false,
  scaleTo = 0.97,
  haptic = 'none',
  hitSlop,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  style,
  contentStyle,
}: TactilePressableProps) {
  const { reduceMotion } = useKipTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    if (disabled) return;
    if (reduceMotion) {
      Animated.timing(opacityAnim, {
        toValue: 0.72,
        duration: 80,
        useNativeDriver: true,
      }).start();
      return;
    }
    Animated.spring(scaleAnim, {
      toValue: scaleTo,
      useNativeDriver: true,
      speed: 44,
      bounciness: 3,
    }).start();
  }, [disabled, opacityAnim, reduceMotion, scaleAnim, scaleTo]);

  const handlePressOut = useCallback(() => {
    if (reduceMotion) {
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }).start();
      return;
    }
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 36,
      bounciness: 4,
    }).start();
  }, [opacityAnim, reduceMotion, scaleAnim]);

  const handlePress = useCallback(
    (e: GestureResponderEvent) => {
      if (disabled) return;
      fireHaptic(haptic);
      onPress?.(e);
    },
    [disabled, haptic, onPress],
  );

  return (
    <Animated.View
      style={[
        {
          transform: [{ scale: scaleAnim }],
          opacity: disabled ? 0.48 : opacityAnim,
        },
        style,
      ]}
    >
      <Pressable
        onPress={handlePress}
        onLongPress={disabled ? undefined : onLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        hitSlop={hitSlop}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ ...accessibilityState, disabled }}
        style={contentStyle}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/* -------------------------------------------------------------------------- */
/*  LargeTitleHeader (iOS Large Title Header with Safe Area & Optional Pill)  */
/* -------------------------------------------------------------------------- */

export interface LargeTitleHeaderProps {
  title: string;
  subtitle?: string;
  rightActionLabel?: string;
  rightActionIcon?: React.ReactNode;
  onRightAction?: () => void;
  rightActionAccessibilityLabel?: string;
  rightAccessory?: React.ReactNode;
  /** Adds safe-area top inset automatically (default: true). */
  includeTopInset?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function LargeTitleHeader({
  title,
  subtitle,
  rightActionLabel,
  rightActionIcon,
  onRightAction,
  rightActionAccessibilityLabel,
  rightAccessory,
  includeTopInset = true,
  style,
}: LargeTitleHeaderProps) {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.largeTitleWrap,
        includeTopInset ? { paddingTop: insets.top + KIP_SPACING.sm } : null,
        style,
      ]}
    >
      <View style={styles.largeTitleRow}>
        <View style={styles.largeTitleTextCol}>
          <Text
            accessibilityRole="header"
            style={[KIP_TYPOGRAPHY.largeTitle, { color: colors.text }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.subhead,
                { color: colors.textSecondary, marginTop: 2 },
              ]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightAccessory ? (
          rightAccessory
        ) : onRightAction && (rightActionLabel || rightActionIcon) ? (
          <TactilePressable
            onPress={onRightAction}
            haptic="light"
            scaleTo={0.95}
            accessibilityRole="button"
            accessibilityLabel={
              rightActionAccessibilityLabel ?? rightActionLabel ?? 'Action'
            }
            contentStyle={[
              styles.headerPillAction,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.separator,
                borderWidth: KIP_HAIRLINE,
              },
              !rightActionLabel ? styles.headerIconOnlyAction : null,
            ]}
          >
            {rightActionIcon}
            {rightActionLabel ? (
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.tint, fontWeight: '600' },
                ]}
                maxFontSizeMultiplier={1.25}
              >
                {rightActionLabel}
              </Text>
            ) : null}
          </TactilePressable>
        ) : null}
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*  InsetGroupedSection (iOS Settings Inset Grouped List Container)           */
/* -------------------------------------------------------------------------- */

export interface InsetGroupedSectionProps {
  title?: string;
  footer?: string;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
  /** Automatically inserts 0.5pt inset hairlines between child rows (default: true). */
  autoDividers?: boolean;
  /** Adds 16pt horizontal margin around the group (default: false; assumes screen already has 16pt padding). */
  insetHorizontal?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function InsetGroupedSection({
  title,
  footer,
  actionLabel,
  onAction,
  children,
  autoDividers = true,
  insetHorizontal = false,
  style,
  contentStyle,
}: InsetGroupedSectionProps) {
  const { colors, isDark } = useKipTheme();

  const validChildren = React.Children.toArray(children).filter(
    (child): child is React.ReactElement<{ icon?: React.ReactNode }> =>
      React.isValidElement(child),
  );

  return (
    <View
      style={[
        styles.insetSectionWrap,
        insetHorizontal ? { marginHorizontal: KIP_SPACING.lg } : null,
        style,
      ]}
    >
      {title || (actionLabel && onAction) ? (
        <View style={styles.insetSectionHeaderRow}>
          {title ? (
            <Text
              accessibilityRole="header"
              style={[
                KIP_TYPOGRAPHY.subhead,
                styles.insetSectionTitle,
                { color: colors.textSecondary },
              ]}
            >
              {title}
            </Text>
          ) : (
            <View />
          )}
          {actionLabel && onAction ? (
            <Pressable
              onPress={() => {
                fireHaptic('selection');
                onAction();
              }}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
              style={styles.insetSectionAction}
            >
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.tint, fontWeight: '600' },
                ]}
              >
                {actionLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.insetSectionCard,
          {
            backgroundColor: colors.surface,
            borderColor: isDark ? 'transparent' : colors.separator,
            borderWidth: isDark ? 0 : KIP_HAIRLINE,
          },
          contentStyle,
        ]}
      >
        {autoDividers
          ? validChildren.map((child, idx) => {
              const hasLeadingIcon = Boolean(child.props?.icon);
              return (
                <React.Fragment key={child.key ?? `row-${idx}`}>
                  {child}
                  {idx < validChildren.length - 1 ? (
                    <View
                      style={[
                        styles.insetDivider,
                        {
                          backgroundColor: colors.separator,
                          marginLeft: hasLeadingIcon ? 58 : KIP_SPACING.lg,
                        },
                      ]}
                    />
                  ) : null}
                </React.Fragment>
              );
            })
          : children}
      </View>

      {footer ? (
        <Text
          style={[
            KIP_TYPOGRAPHY.footnote,
            styles.insetSectionFooter,
            { color: colors.textSecondary },
          ]}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*  InsetRow (iOS Settings Row with 30x30 Rounded-Square Icon Badge)          */
/* -------------------------------------------------------------------------- */

export interface InsetRowProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  iconBg?: string;
  value?: string;
  rightAccessory?: React.ReactNode;
  showChevron?: boolean;
  destructive?: boolean;
  tintTitle?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  haptic?: KipHapticKind;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  /** Optional inline expanded content rendered cleanly inside the row below the main line. */
  children?: React.ReactNode;
}

export function InsetRow({
  title,
  subtitle,
  icon,
  iconBg,
  value,
  rightAccessory,
  showChevron,
  destructive = false,
  tintTitle = false,
  onPress,
  disabled = false,
  haptic = 'selection',
  accessibilityLabel,
  accessibilityHint,
  style,
  children,
}: InsetRowProps) {
  const { colors } = useKipTheme();
  const [pressed, setPressed] = useState(false);

  const isInteractive = Boolean(onPress) && !disabled;
  const shouldShowChevron =
    showChevron !== undefined
      ? showChevron
      : isInteractive && !rightAccessory;

  const titleColor = destructive
    ? colors.danger
    : tintTitle
      ? colors.tint
      : colors.text;

  const rowContent = (
    <View style={[styles.insetRowInner, style]}>
      <View style={styles.insetRowMain}>
        {icon ? (
          <View
            style={[
              styles.insetIconBadge,
              { backgroundColor: iconBg ?? colors.tintMuted },
            ]}
          >
            {icon}
          </View>
        ) : null}

        <View style={styles.insetRowTextCol}>
          <Text
            style={[
              KIP_TYPOGRAPHY.body,
              {
                color: titleColor,
                fontWeight: tintTitle || destructive ? '600' : '500',
              },
            ]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.subhead,
                { color: colors.textSecondary, marginTop: 2 },
              ]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.insetRowTrailing}>
          {value ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.body,
                KIP_TABULAR_NUMS,
                { color: colors.textSecondary },
              ]}
            >
              {value}
            </Text>
          ) : null}
          {rightAccessory}
          {shouldShowChevron ? (
            <ChevronRightIcon size={15} color={colors.textTertiary} />
          ) : null}
        </View>
      </View>

      {children ? <View style={styles.insetRowExpanded}>{children}</View> : null}
    </View>
  );

  if (!onPress) {
    return (
      <View
        accessible={Boolean(accessibilityLabel)}
        accessibilityLabel={accessibilityLabel}
      >
        {rowContent}
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        fireHaptic(haptic);
        onPress();
      }}
      onPressIn={() => {
        if (!disabled) setPressed(true);
      }}
      onPressOut={() => setPressed(false)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={
        accessibilityLabel ?? (value ? `${title}, ${value}` : title)
      }
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={[
        {
          backgroundColor: pressed ? colors.surfacePressed : 'transparent',
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {rowContent}
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/*  FloatingCapsule (Apple Maps Translucent Floating Control Capsule)         */
/* -------------------------------------------------------------------------- */

export interface FloatingCapsuleProps {
  children: React.ReactNode;
  orientation?: 'vertical' | 'horizontal';
  autoDividers?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function FloatingCapsule({
  children,
  orientation = 'vertical',
  autoDividers = orientation === 'vertical',
  style,
}: FloatingCapsuleProps) {
  const { colors, floatingShadow } = useKipTheme();
  const validChildren = React.Children.toArray(children).filter(
    React.isValidElement,
  );

  return (
    <View
      style={[
        styles.floatingCapsule,
        orientation === 'horizontal'
          ? styles.floatingCapsuleHorizontal
          : styles.floatingCapsuleVertical,
        {
          backgroundColor: colors.chromeOverlay,
          borderColor: colors.borderSubtle,
        },
        floatingShadow,
        style,
      ]}
    >
      {autoDividers
        ? validChildren.map((child, idx) => (
            <React.Fragment key={child.key ?? `cap-${idx}`}>
              {child}
              {idx < validChildren.length - 1 ? (
                <View
                  style={
                    orientation === 'vertical'
                      ? [
                          styles.capsuleDividerVertical,
                          { backgroundColor: colors.separator },
                        ]
                      : [
                          styles.capsuleDividerHorizontal,
                          { backgroundColor: colors.separator },
                        ]
                  }
                />
              ) : null}
            </React.Fragment>
          ))
        : children}
    </View>
  );
}

export interface FloatingCapsuleButtonProps {
  icon: React.ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  active?: boolean;
  disabled?: boolean;
  haptic?: KipHapticKind;
  style?: StyleProp<ViewStyle>;
}

export function FloatingCapsuleButton({
  icon,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  active = false,
  disabled = false,
  haptic = 'light',
  style,
}: FloatingCapsuleButtonProps) {
  const { colors } = useKipTheme();
  return (
    <TactilePressable
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.92}
      haptic={haptic}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected: active, disabled }}
      contentStyle={[
        styles.floatingCapsuleBtn,
        active ? { backgroundColor: colors.tintMuted } : null,
        style,
      ]}
    >
      {icon}
    </TactilePressable>
  );
}

/* -------------------------------------------------------------------------- */
/*  SheetGrabber (36x5 Centered iOS Bottom-Sheet Handle)                      */
/* -------------------------------------------------------------------------- */

export function SheetGrabber({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useKipTheme();
  return (
    <View style={[styles.grabberWrap, style]} accessible={false}>
      <View style={[styles.grabberPill, { backgroundColor: colors.grabber }]} />
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*  TactileButton (Primary / Secondary / Destructive / Ghost)                 */
/* -------------------------------------------------------------------------- */

export interface TactileButtonProps {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'destructive' | 'ghost';
  size?: 'lg' | 'md' | 'sm';
  icon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  pill?: boolean;
  haptic?: KipHapticKind;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function TactileButton({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  trailingIcon,
  loading = false,
  disabled = false,
  fullWidth = false,
  pill = false,
  haptic,
  accessibilityLabel,
  accessibilityHint,
  style,
  textStyle,
}: TactileButtonProps) {
  const { colors } = useKipTheme();
  const isDisabled = disabled || loading;

  const resolvedHaptic: KipHapticKind =
    haptic ?? (variant === 'primary' || variant === 'destructive' ? 'medium' : 'light');

  const palette = {
    primary: {
      bg: colors.tint,
      fg: colors.textInverse,
      border: 'transparent',
      borderWidth: 0,
    },
    secondary: {
      bg: colors.surfaceElevated,
      fg: colors.text,
      border: colors.separator,
      borderWidth: KIP_HAIRLINE,
    },
    destructive: {
      bg: colors.danger,
      fg: colors.textInverse,
      border: 'transparent',
      borderWidth: 0,
    },
    ghost: {
      bg: 'transparent',
      fg: colors.tint,
      border: 'transparent',
      borderWidth: 0,
    },
  }[variant];

  const minHeight = size === 'lg' ? 50 : KIP_TOUCH_TARGET;
  const paddingHorizontal =
    size === 'sm' ? KIP_SPACING.md : size === 'md' ? KIP_SPACING.lg : KIP_SPACING.section;
  const labelTypo =
    size === 'sm'
      ? { ...KIP_TYPOGRAPHY.subhead, fontWeight: '600' as const }
      : KIP_TYPOGRAPHY.headline;

  return (
    <TactilePressable
      onPress={onPress}
      disabled={isDisabled}
      scaleTo={0.97}
      haptic={resolvedHaptic}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[fullWidth ? { width: '100%' } : null, style]}
      contentStyle={[
        styles.tactileButton,
        {
          minHeight,
          paddingHorizontal,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: palette.borderWidth,
          borderRadius: pill ? KIP_RADII.pill : KIP_RADII.lg,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : (
        <>
          {icon}
          <Text
            style={[labelTypo, { color: palette.fg }, textStyle]}
            numberOfLines={1}
          >
            {label}
          </Text>
          {trailingIcon}
        </>
      )}
    </TactilePressable>
  );
}

/* -------------------------------------------------------------------------- */
/*  SegmentedControl (Native iOS Segmented Picker)                            */
/* -------------------------------------------------------------------------- */

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDark } = useKipTheme();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.segmentedWell,
        { backgroundColor: colors.surfaceElevated },
        style,
      ]}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => {
              if (!selected) {
                fireHaptic('selection');
                onChange(opt.value);
              }
            }}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={opt.label}
            style={[
              styles.segmentedItem,
              selected
                ? {
                    backgroundColor: colors.segmentThumb,
                    borderColor: isDark ? colors.borderSubtle : colors.separator,
                    borderWidth: KIP_HAIRLINE,
                  }
                : null,
            ]}
          >
            {opt.icon}
            <Text
              style={[
                KIP_TYPOGRAPHY.subhead,
                {
                  color: selected ? colors.text : colors.textSecondary,
                  fontWeight: selected ? '600' : '500',
                },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.25}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*  Backwards-Compatible Primitives (Upgraded to iOS Tonal Craft)             */
/* -------------------------------------------------------------------------- */

export function KipCard({
  children,
  style,
  elevated = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
}) {
  const { colors, isDark } = useKipTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? colors.surfaceElevated : colors.surface,
          borderColor: isDark ? colors.separator : colors.separator,
          borderWidth: isDark ? 0 : KIP_HAIRLINE,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function KipBadge({
  label,
  tone = 'secondary',
  icon,
  style,
}: {
  label: string;
  tone?: 'secondary' | 'accent' | 'danger' | 'success' | 'neutral';
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useKipTheme();
  const map = {
    secondary: { bg: colors.tintMuted, fg: colors.tint },
    accent: { bg: colors.accentMuted, fg: colors.accent },
    danger: { bg: colors.dangerMuted, fg: colors.danger },
    success: { bg: colors.successMuted, fg: colors.success },
    neutral: { bg: colors.surfaceElevated, fg: colors.textSecondary },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: map.bg }, style]}>
      {icon}
      <Text
        style={[KIP_TYPOGRAPHY.footnote, { color: map.fg, fontWeight: '600' }]}
        maxFontSizeMultiplier={1.25}
      >
        {label}
      </Text>
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useKipTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text
          accessibilityRole="header"
          style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[
              KIP_TYPOGRAPHY.subhead,
              { color: colors.textSecondary, marginTop: 2 },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={() => {
            fireHaptic('selection');
            onAction();
          }}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={styles.sectionHeaderAction}
        >
          <Text
            style={[
              KIP_TYPOGRAPHY.subhead,
              { color: colors.tint, fontWeight: '600' },
            ]}
          >
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*  Styles                                                                    */
/* -------------------------------------------------------------------------- */

const styles = StyleSheet.create({
  largeTitleWrap: {
    paddingBottom: KIP_SPACING.md,
  },
  largeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: KIP_SPACING.md,
  },
  largeTitleTextCol: {
    flex: 1,
  },
  headerPillAction: {
    minHeight: KIP_TOUCH_TARGET,
    minWidth: KIP_TOUCH_TARGET,
    paddingHorizontal: KIP_SPACING.md,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  headerIconOnlyAction: {
    width: KIP_TOUCH_TARGET,
    paddingHorizontal: 0,
  },
  insetSectionWrap: {
    marginTop: KIP_SPACING.section,
  },
  insetSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.lg,
    marginBottom: KIP_SPACING.sm,
  },
  insetSectionTitle: {
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  insetSectionAction: {
    minHeight: KIP_TOUCH_TARGET,
    justifyContent: 'center',
    paddingLeft: KIP_SPACING.sm,
  },
  insetSectionCard: {
    borderRadius: KIP_RADII.lg,
    overflow: 'hidden',
  },
  insetDivider: {
    height: KIP_HAIRLINE,
  },
  insetSectionFooter: {
    paddingHorizontal: KIP_SPACING.lg,
    marginTop: KIP_SPACING.sm,
  },
  insetRowInner: {
    minHeight: 52,
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: 11,
    justifyContent: 'center',
  },
  insetRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  insetIconBadge: {
    width: 30,
    height: 30,
    borderRadius: KIP_RADII.iconBadge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insetRowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  insetRowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  insetRowExpanded: {
    marginTop: KIP_SPACING.md,
  },
  floatingCapsule: {
    borderWidth: KIP_HAIRLINE,
    borderRadius: KIP_RADII.pill,
    overflow: 'hidden',
  },
  floatingCapsuleVertical: {
    width: 46,
    alignItems: 'center',
  },
  floatingCapsuleHorizontal: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
  },
  floatingCapsuleBtn: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsuleDividerVertical: {
    width: 26,
    height: KIP_HAIRLINE,
  },
  capsuleDividerHorizontal: {
    width: KIP_HAIRLINE,
    height: 24,
  },
  grabberWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 8,
  },
  grabberPill: {
    width: 36,
    height: 5,
    borderRadius: KIP_RADII.pill,
  },
  tactileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: KIP_SPACING.sm,
  },
  segmentedWell: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: KIP_RADII.md,
    gap: 2,
  },
  segmentedItem: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: KIP_SPACING.sm,
    borderRadius: KIP_RADII.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  card: {
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.lg,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: KIP_RADII.pill,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: KIP_SPACING.md,
    marginBottom: KIP_SPACING.sm,
  },
  sectionHeaderAction: {
    minHeight: KIP_TOUCH_TARGET,
    justifyContent: 'center',
    paddingLeft: KIP_SPACING.sm,
  },
});
