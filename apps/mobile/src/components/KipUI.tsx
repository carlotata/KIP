import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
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
  KIP_BORDER_WIDTH,
  KIP_HAIRLINE,
  KIP_RADII,
  KIP_SPACING,
  KIP_SPRING,
  KIP_TABULAR_NUMS,
  KIP_TOUCH_TARGET,
  KIP_TYPOGRAPHY,
} from '../theme/tokens';
import { ChevronRightIcon } from './KipIcons';

const KIP_FAVICON = require('../../assets/kip/favicon.png');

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
/*  TactilePressable (Material 3 Expressive Spring Physics)                   */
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
  scaleTo = 0.96,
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
      ...KIP_SPRING.pressIn,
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
      ...KIP_SPRING.pressOut,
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
          opacity: disabled ? 0.45 : opacityAnim,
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
/*  LargeTitleHeader (Material 3 Expressive Top App Bar)                      */
/* -------------------------------------------------------------------------- */

export interface LargeTitleHeaderProps {
  title: string;
  subtitle?: string;
  rightActionLabel?: string;
  rightActionIcon?: React.ReactNode;
  onRightAction?: () => void;
  rightActionAccessibilityLabel?: string;
  rightAccessory?: React.ReactNode;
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
        includeTopInset ? { paddingTop: insets.top + KIP_SPACING.md } : null,
        style,
      ]}
    >
      <View style={styles.largeTitleRow}>
        <Image source={KIP_FAVICON} style={styles.headerBrandFavicon} />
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
                { color: colors.textSecondary, marginTop: 4 },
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
            scaleTo={0.94}
            accessibilityRole="button"
            accessibilityLabel={
              rightActionAccessibilityLabel ?? rightActionLabel ?? 'Action'
            }
            contentStyle={[
              styles.headerPillAction,
              {
                backgroundColor: colors.secondaryContainer,
              },
              !rightActionLabel ? styles.headerIconOnlyAction : null,
            ]}
          >
            {rightActionIcon}
            {rightActionLabel ? (
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.onSecondaryContainer, fontWeight: '700' },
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
/*  InsetGroupedSection (Material 3 Expressive Tonal Container Group)         */
/* -------------------------------------------------------------------------- */

export interface InsetGroupedSectionProps {
  title?: string;
  footer?: string;
  actionLabel?: string;
  onAction?: () => void;
  children: React.ReactNode;
  autoDividers?: boolean;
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
  const { colors } = useKipTheme();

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
                { color: colors.primary },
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
                  { color: colors.primary, fontWeight: '700' },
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
            borderColor: colors.border,
            borderWidth: KIP_BORDER_WIDTH,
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
                          backgroundColor: colors.outlineVariant,
                          marginLeft: hasLeadingIcon ? 68 : KIP_SPACING.lg,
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
/*  InsetRow (Material 3 Expressive ListItem with 40dp Tonal Icon Tile)       */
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
      ? colors.primary
      : colors.text;

  const rowContent = (
    <View style={[styles.insetRowInner, style]}>
      <View style={styles.insetRowMain}>
        {icon ? (
          <View
            style={[
              styles.insetIconBadge,
              { backgroundColor: iconBg ?? colors.secondaryContainer },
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
                fontWeight: tintTitle || destructive ? '700' : '600',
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
                KIP_TYPOGRAPHY.subhead,
                KIP_TABULAR_NUMS,
                { color: colors.textSecondary, fontWeight: '600' },
              ]}
            >
              {value}
            </Text>
          ) : null}
          {rightAccessory}
          {shouldShowChevron ? (
            <ChevronRightIcon size={16} color={colors.textTertiary} />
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
/*  FloatingCapsule (Material 3 Expressive Floating Toolbar / FAB Cluster)    */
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
  autoDividers = false,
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
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: KIP_BORDER_WIDTH,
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
                          { backgroundColor: colors.outlineVariant },
                        ]
                      : [
                          styles.capsuleDividerHorizontal,
                          { backgroundColor: colors.outlineVariant },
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
      scaleTo={0.9}
      haptic={haptic}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected: active, disabled }}
      contentStyle={[
        styles.floatingCapsuleBtn,
        active ? { backgroundColor: colors.primaryContainer } : null,
        style,
      ]}
    >
      {icon}
    </TactilePressable>
  );
}

/* -------------------------------------------------------------------------- */
/*  SheetGrabber (Material 3 Bottom Sheet Drag Handle — 32x4dp)               */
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
/*  TactileButton (Material 3 Expressive Filled / Tonal / Destructive / Text) */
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
  pill = true,
  haptic,
  accessibilityLabel,
  accessibilityHint,
  style,
  textStyle,
}: TactileButtonProps) {
  const { colors } = useKipTheme();
  const isDisabled = disabled || loading;

  const resolvedHaptic: KipHapticKind =
    haptic ??
    (variant === 'primary' || variant === 'destructive' ? 'medium' : 'light');

  const palette = {
    primary: {
      bg: colors.primary,
      fg: colors.onPrimary,
      border: colors.primaryShadow,
      borderWidth: KIP_BORDER_WIDTH,
      bottomWidth: 3.5,
    },
    secondary: {
      bg: colors.surface,
      fg: colors.text,
      border: colors.border,
      borderWidth: KIP_BORDER_WIDTH,
      bottomWidth: 3,
    },
    destructive: {
      bg: colors.danger,
      fg: colors.onPrimary,
      border: colors.danger,
      borderWidth: KIP_BORDER_WIDTH,
      bottomWidth: 3,
    },
    ghost: {
      bg: 'transparent',
      fg: colors.primary,
      border: 'transparent',
      borderWidth: 0,
      bottomWidth: 0,
    },
  }[variant];

  const minHeight = size === 'lg' ? 54 : size === 'md' ? 48 : 42;
  const paddingHorizontal =
    size === 'sm' ? KIP_SPACING.lg : size === 'md' ? KIP_SPACING.section : KIP_SPACING.xl;
  const labelTypo =
    size === 'sm'
      ? { ...KIP_TYPOGRAPHY.subhead, fontWeight: '700' as const }
      : { ...KIP_TYPOGRAPHY.headline, fontWeight: '700' as const };

  return (
    <TactilePressable
      onPress={onPress}
      disabled={isDisabled}
      scaleTo={0.96}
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
          borderRadius: 14,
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
/*  SegmentedControl (Material 3 Expressive Segmented Button Group)           */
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
  const { colors } = useKipTheme();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.segmentedWell,
        {
          backgroundColor: colors.surfaceContainerHigh,
          borderColor: colors.border,
          borderWidth: KIP_BORDER_WIDTH,
        },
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
                    backgroundColor: colors.primaryContainer,
                  }
                : null,
            ]}
          >
            {opt.icon}
            <Text
              style={[
                KIP_TYPOGRAPHY.subhead,
                {
                  color: selected
                    ? colors.onPrimaryContainer
                    : colors.textSecondary,
                  fontWeight: selected ? '700' : '500',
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
/*  Expressive Surface Card & Status Chips                                    */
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
  const { colors } = useKipTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated
            ? colors.surfaceContainerHigh
            : colors.surface,
          borderColor: colors.border,
          borderWidth: KIP_BORDER_WIDTH,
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
    secondary: { bg: colors.secondaryContainer, fg: colors.onSecondaryContainer },
    accent: { bg: colors.tertiaryContainer, fg: colors.onTertiaryContainer },
    danger: { bg: colors.dangerMuted, fg: colors.danger },
    success: { bg: colors.primaryContainer, fg: colors.onPrimaryContainer },
    neutral: { bg: colors.surfaceContainerHigh, fg: colors.textSecondary },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: map.bg }, style]}>
      {icon}
      <Text
        style={[KIP_TYPOGRAPHY.footnote, { color: map.fg, fontWeight: '700' }]}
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
              { color: colors.primary, fontWeight: '700' },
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
/*  KipSkeleton (Material 3 Expressive Tonal Pulse Skeleton Loader)           */
/* -------------------------------------------------------------------------- */

export interface KipSkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function KipSkeleton({
  width = '100%',
  height = 16,
  borderRadius = KIP_RADII.sm,
  style,
}: KipSkeletonProps) {
  const { colors, reduceMotion } = useKipTheme();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(0.65);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 820,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 820,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  return (
    <Animated.View
      accessible={false}
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.surfaceContainerHighest,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

export function KipSkeletonRow({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useKipTheme();
  return (
    <View
      style={[
        styles.skeletonRow,
        { backgroundColor: colors.surfaceContainerLow },
        style,
      ]}
    >
      <KipSkeleton width={40} height={40} borderRadius={12} />
      <View style={styles.skeletonTextCol}>
        <KipSkeleton width="62%" height={15} borderRadius={8} />
        <KipSkeleton width="42%" height={12} borderRadius={6} />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/*  Styles                                                                    */
/* -------------------------------------------------------------------------- */

const styles = StyleSheet.create({
  largeTitleWrap: {
    paddingBottom: KIP_SPACING.lg,
  },
  largeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: KIP_SPACING.md,
  },
  headerBrandFavicon: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  largeTitleTextCol: {
    flex: 1,
  },
  headerPillAction: {
    minHeight: KIP_TOUCH_TARGET,
    minWidth: KIP_TOUCH_TARGET,
    paddingHorizontal: KIP_SPACING.lg,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  headerIconOnlyAction: {
    width: KIP_TOUCH_TARGET,
    paddingHorizontal: 0,
  },
  insetSectionWrap: {
    marginTop: KIP_SPACING.xl,
  },
  insetSectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: KIP_SPACING.sm,
    marginBottom: KIP_SPACING.sm,
  },
  insetSectionTitle: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  insetSectionAction: {
    minHeight: KIP_TOUCH_TARGET,
    justifyContent: 'center',
    paddingLeft: KIP_SPACING.sm,
  },
  insetSectionCard: {
    borderRadius: KIP_RADII.xl,
    overflow: 'hidden',
  },
  insetDivider: {
    height: KIP_HAIRLINE,
  },
  insetSectionFooter: {
    paddingHorizontal: KIP_SPACING.sm,
    marginTop: KIP_SPACING.sm,
  },
  insetRowInner: {
    minHeight: 60,
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: 12,
    justifyContent: 'center',
  },
  insetRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  insetIconBadge: {
    width: 38,
    height: 38,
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
    gap: 8,
  },
  insetRowExpanded: {
    marginTop: KIP_SPACING.md,
  },
  floatingCapsule: {
    borderRadius: KIP_RADII.xl,
    padding: 4,
    gap: 4,
    overflow: 'hidden',
  },
  floatingCapsuleVertical: {
    width: 56,
    alignItems: 'center',
  },
  floatingCapsuleHorizontal: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
  },
  floatingCapsuleBtn: {
    width: 48,
    height: 48,
    borderRadius: KIP_RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  capsuleDividerVertical: {
    width: 24,
    height: KIP_HAIRLINE,
  },
  capsuleDividerHorizontal: {
    width: KIP_HAIRLINE,
    height: 24,
  },
  grabberWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
    paddingBottom: 10,
  },
  grabberPill: {
    width: 34,
    height: 4,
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
    padding: 4,
    borderRadius: KIP_RADII.pill,
    gap: 4,
  },
  segmentedItem: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: KIP_SPACING.md,
    borderRadius: KIP_RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  card: {
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.xl,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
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
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: 14,
    borderRadius: KIP_RADII.lg,
  },
  skeletonTextCol: {
    flex: 1,
    gap: 8,
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: KIP_SPACING.xl,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: KIP_RADII.lg,
    borderWidth: KIP_BORDER_WIDTH,
    padding: KIP_SPACING.lg,
  },
});

export interface KipDialogAction {
  label: string;
  variant?: 'primary' | 'secondary' | 'destructive';
  onPress?: () => void;
}

export interface KipDialogModalProps {
  visible: boolean;
  kicker?: string;
  title: string;
  message?: string;
  actions: KipDialogAction[];
  onClose: () => void;
}

/**
 * Shared KIP modal dialog replacing native Android Alert.alert.
 * Always dismissible via Android Back button or tapping outside,
 * and supports unlimited action buttons in consistent KIP styling.
 */
export function KipDialogModal({
  visible,
  kicker,
  title,
  message,
  actions,
  onClose,
}: KipDialogModalProps) {
  const { colors } = useKipTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.dialogBackdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.dialogCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {kicker ? (
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.primary }]}>
              {kicker}
            </Text>
          ) : null}
          <Text
            style={[
              KIP_TYPOGRAPHY.title2,
              { color: colors.text, marginTop: kicker ? 4 : 0 },
            ]}
          >
            {title}
          </Text>
          {message ? (
            <Text
              style={[
                KIP_TYPOGRAPHY.body,
                { color: colors.textSecondary, marginTop: KIP_SPACING.xs },
              ]}
            >
              {message}
            </Text>
          ) : null}
          <View style={{ gap: KIP_SPACING.sm, marginTop: KIP_SPACING.lg }}>
            {actions.map((action, idx) => (
              <TactileButton
                key={`${action.label}-${idx}`}
                label={action.label}
                variant={action.variant ?? 'secondary'}
                size="md"
                fullWidth
                onPress={() => {
                  onClose();
                  action.onPress?.();
                }}
              />
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
