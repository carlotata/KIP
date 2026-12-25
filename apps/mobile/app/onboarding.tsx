import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KipMascot } from '../src/components/KipMascot';
import {
  CheckCircleIcon,
  GpsIcon,
  MapIcon,
  ShieldIcon,
  SparkleAiIcon,
} from '../src/components/KipIcons';
import { TactileButton } from '../src/components/KipUI';
import { useKipTheme } from '../src/theme/ThemeProvider';
import {
  KIP_HAIRLINE,
  KIP_ICON_BADGE_COLORS,
  KIP_RADII,
  KIP_SPACING,
  KIP_TYPOGRAPHY,
} from '../src/theme/tokens';
import { requestLocationPermissions } from '../src/features/tracking/backgroundTracker';
import { useKipStore } from '../src/store/useKipStore';

const FEATURES = [
  {
    key: 'offline',
    title: 'Offline Maps & Routing',
    description:
      'Download SHA-256 verified regional tiles and routing graphs to navigate cleanly in airplane mode.',
    iconBg: KIP_ICON_BADGE_COLORS.maps,
    renderIcon: () => <MapIcon size={20} color="#FFFFFF" />,
  },
  {
    key: 'gps',
    title: 'Private Background GPS',
    description:
      'Your GPS tracks stay in local SQLite by default. Background GPS runs only while you actively record.',
    iconBg: KIP_ICON_BADGE_COLORS.privacy,
    renderIcon: () => <ShieldIcon size={20} color="#FFFFFF" />,
  },
  {
    key: 'ai',
    title: 'On-Device Local AI',
    description:
      'Optionally install quantized GGUF models that answer locally on your phone with zero cloud fallback.',
    iconBg: KIP_ICON_BADGE_COLORS.ai,
    renderIcon: () => <SparkleAiIcon size={20} color="#FFFFFF" />,
  },
] as const;

export default function OnboardingScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const completeOnboarding = useKipStore((s) => s.completeOnboarding);
  const [permStatus, setPermStatus] = useState<{
    granted: boolean;
    message: string;
  } | null>(null);
  const [requestingPerm, setRequestingPerm] = useState(false);

  const handleEnableLocation = async () => {
    setRequestingPerm(true);
    try {
      const res = await requestLocationPermissions(false);
      if (res.foregroundGranted) {
        setPermStatus({
          granted: true,
          message: 'Location enabled for offline maps & GPS tracking.',
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        setPermStatus({
          granted: false,
          message: 'Location denied. You can enable it anytime in system settings.',
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    } finally {
      setRequestingPerm(false);
    }
  };

  const handleContinueAsGuest = () => {
    completeOnboarding();
    router.replace('/(tabs)');
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + KIP_SPACING.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <KipMascot state="idle" size={96} />
          <Text
            accessibilityRole="header"
            style={[styles.heroTitle, { color: colors.text }]}
          >
            Welcome to KIP
          </Text>
          <Text
            style={[
              KIP_TYPOGRAPHY.body,
              {
                color: colors.textSecondary,
                textAlign: 'center',
                marginTop: KIP_SPACING.sm,
                maxWidth: 310,
              },
            ]}
          >
            Find your way and keep your journey — even without a signal.
          </Text>
        </View>

        <View style={styles.featureList}>
          {FEATURES.map((feat) => (
            <View key={feat.key} style={styles.featureRow}>
              <View
                style={[styles.featureBadge, { backgroundColor: feat.iconBg }]}
              >
                {feat.renderIcon()}
              </View>
              <View style={styles.featureTextCol}>
                <Text
                  style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}
                >
                  {feat.title}
                </Text>
                <Text
                  style={[
                    KIP_TYPOGRAPHY.subhead,
                    { color: colors.textSecondary, marginTop: 3 },
                  ]}
                >
                  {feat.description}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Bottom Pinned CTA Dock */}
      <View
        style={[
          styles.footerDock,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.separator,
            paddingBottom: Math.max(insets.bottom, KIP_SPACING.lg),
          },
        ]}
      >
        {permStatus ? (
          <View
            style={[
              styles.permFeedback,
              {
                backgroundColor: permStatus.granted
                  ? colors.successMuted
                  : colors.accentMuted,
              },
            ]}
          >
            <CheckCircleIcon
              size={15}
              color={permStatus.granted ? colors.success : colors.accent}
            />
            <Text
              style={[
                KIP_TYPOGRAPHY.footnote,
                {
                  color: permStatus.granted ? colors.success : colors.accent,
                  flex: 1,
                },
              ]}
            >
              {permStatus.message}
            </Text>
          </View>
        ) : null}

        <TactileButton
          label={
            permStatus?.granted ? 'Location Access Enabled' : 'Allow Location Access'
          }
          variant="secondary"
          size="lg"
          fullWidth
          loading={requestingPerm}
          icon={<GpsIcon size={18} color={colors.tint} />}
          onPress={() => void handleEnableLocation()}
        />

        <TactileButton
          label="Continue in Guest Mode"
          variant="primary"
          size="lg"
          fullWidth
          onPress={handleContinueAsGuest}
        />

        <Text
          style={[
            KIP_TYPOGRAPHY.footnote,
            { color: colors.textSecondary, textAlign: 'center', marginTop: 2 },
          ]}
        >
          No account or AI model download required to start.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: KIP_SPACING.xl,
    paddingBottom: KIP_SPACING.xl,
    flexGrow: 1,
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
    marginBottom: KIP_SPACING.xxl,
  },
  heroTitle: {
    fontSize: 32,
    fontWeight: '700',
    lineHeight: 38,
    letterSpacing: -0.4,
    marginTop: KIP_SPACING.lg,
    textAlign: 'center',
  },
  featureList: {
    gap: KIP_SPACING.xl,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: KIP_SPACING.lg,
  },
  featureBadge: {
    width: 42,
    height: 42,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  featureTextCol: {
    flex: 1,
  },
  footerDock: {
    paddingHorizontal: KIP_SPACING.xl,
    paddingTop: KIP_SPACING.md,
    borderTopWidth: KIP_HAIRLINE,
    gap: KIP_SPACING.md,
  },
  permFeedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    paddingHorizontal: KIP_SPACING.md,
    paddingVertical: 10,
    borderRadius: KIP_RADII.md,
  },
});
