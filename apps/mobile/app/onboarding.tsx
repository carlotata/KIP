import React, { useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { KipMascot } from '../src/components/KipMascot';
import { useKipTheme } from '../src/theme/ThemeProvider';
import { KIP_BRAND, KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../src/theme/tokens';
import { requestLocationPermissions } from '../src/features/tracking/backgroundTracker';
import { useKipStore } from '../src/store/useKipStore';

export default function OnboardingScreen() {
  const { colors } = useKipTheme();
  const router = useRouter();
  const completeOnboarding = useKipStore((s) => s.completeOnboarding);
  const [permStatus, setPermStatus] = useState<string | null>(null);

  const handleEnableLocation = async () => {
    const res = await requestLocationPermissions(false);
    setPermStatus(
      res.foregroundGranted
        ? 'Location enabled for maps & GPS tracking.'
        : 'Location denied. You can enable it later in system settings.',
    );
  };

  const handleContinueAsGuest = () => {
    completeOnboarding();
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <KipMascot state="idle" size={112} />
        <Text style={[KIP_TYPOGRAPHY.h1, { color: colors.text, marginTop: KIP_SPACING.lg }]}>
          {KIP_BRAND.name}
        </Text>
        <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.secondary, letterSpacing: 1.2 }]}>
          {KIP_BRAND.tagline}
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>Offline-First by Design</Text>
          <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 6 }]}>
            Download map regions and routing graphs for navigation without internet, record GPS
            activities locally, and optionally install an on-device AI model when ready.
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[KIP_TYPOGRAPHY.h3, { color: colors.text }]}>Location Privacy</Text>
          <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textMuted, marginTop: 6 }]}>
            Your GPS tracks stay private on your device by default. Background GPS runs only while
            you actively record a journey.
          </Text>
          <Pressable
            onPress={handleEnableLocation}
            style={[styles.secondaryBtn, { borderColor: colors.secondary }]}
          >
            <Text style={{ color: colors.secondary, fontWeight: '600' }}>
              Allow Location Access
            </Text>
          </Pressable>
          {permStatus ? (
            <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.accent, marginTop: 8 }]}>
              {permStatus}
            </Text>
          ) : null}
        </View>

        <Pressable
          onPress={handleContinueAsGuest}
          style={[styles.primaryBtn, { backgroundColor: colors.secondary }]}
        >
          <Text style={{ color: colors.textInverse, fontWeight: '700', fontSize: 16 }}>
            Continue in Guest Mode
          </Text>
        </Pressable>
        <Text style={[KIP_TYPOGRAPHY.caption, { color: colors.textMuted, textAlign: 'center' }]}>
          No account or AI model download required to start.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    flex: 1,
    padding: KIP_SPACING.xl,
    justifyContent: 'center',
    alignItems: 'center',
    gap: KIP_SPACING.md,
  },
  card: {
    width: '100%',
    padding: KIP_SPACING.lg,
    borderRadius: KIP_RADII.lg,
    borderWidth: 1,
  },
  secondaryBtn: {
    marginTop: KIP_SPACING.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: KIP_RADII.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  primaryBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: KIP_RADII.md,
    alignItems: 'center',
    marginTop: KIP_SPACING.sm,
  },
});
