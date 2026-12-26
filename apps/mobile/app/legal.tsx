import React, { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useKipTheme } from '../src/theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TYPOGRAPHY,
} from '../src/theme/tokens';
import { TactileButton } from '../src/components/KipUI';
import {
  LEGAL_DOCS,
  LEGAL_UPDATED_AT,
  getLegalSections,
  getLegalTitle,
  parseLegalDoc,
  type LegalDocId,
} from '../src/legal/legalText';
import { useKipStore } from '../src/store/useKipStore';

/**
 * Terms, privacy and safety text. When `gate` is set, the user must agree
 * before the app opens. In normal mode the screen only shows the documents.
 */
export default function LegalScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ doc?: string; gate?: string }>();

  const gate = params.gate === '1';
  const [doc, setDoc] = useState<LegalDocId>(parseLegalDoc(params.doc));
  const [agreed, setAgreed] = useState(false);

  const legalAccepted = useKipStore((s) => s.legalAccepted);
  const acceptLegalTerms = useKipStore((s) => s.acceptLegalTerms);
  const onboardingCompleted = useKipStore((s) => s.onboardingCompleted);
  const offlineRegions = useKipStore((s) => s.offlineRegions);

  const sections = useMemo(() => getLegalSections(doc), [doc]);

  // Prevent Android hardware back from bypassing the mandatory terms gate
  useEffect(() => {
    if (!gate) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [gate]);

  const handleAgree = () => {
    acceptLegalTerms();
    const hasMap = offlineRegions.some((r) => r.navigationReady);
    if (!onboardingCompleted || !hasMap) {
      router.replace('/onboarding');
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 20) }]}>
        <View style={styles.headerRow}>
          <Text style={[KIP_TYPOGRAPHY.title1, { color: colors.text }]}>
            {gate ? 'Before You Start' : getLegalTitle(doc)}
          </Text>
          {!gate ? (
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Close legal documents"
              style={[styles.closeBtn, { borderColor: colors.border }]}
            >
              <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.text }]}>Close</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.textSecondary }]}>
          Last updated {LEGAL_UPDATED_AT}. KIP is free software. Read these
          documents before you use it.
        </Text>

        <View style={styles.tabRow}>
          {LEGAL_DOCS.map((item) => {
            const active = item.id === doc;
            return (
              <Pressable
                key={item.id}
                onPress={() => setDoc(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.tab,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    KIP_TYPOGRAPHY.footnote,
                    { color: active ? colors.onPrimary : colors.text, fontWeight: '800' },
                  ]}
                >
                  {item.short}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: gate ? 24 : Math.max(insets.bottom, 24) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[KIP_TYPOGRAPHY.headline, { color: colors.text }]}>
          {getLegalTitle(doc)}
        </Text>
        {sections.map((section) => (
          <View key={section.heading} style={styles.section}>
            <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.text, fontWeight: '800' }]}>
              {section.heading}
            </Text>
            <Text style={[KIP_TYPOGRAPHY.body, { color: colors.textSecondary }]}>
              {section.body}
            </Text>
          </View>
        ))}
        <Text
          style={[KIP_TYPOGRAPHY.caption, { color: colors.textSecondary, marginTop: 8 }]}
        >
          This text is a plain-language record of risk and data handling. It is not
          legal advice.
        </Text>
      </ScrollView>

      {gate ? (
        <View
          style={[
            styles.gateBar,
            {
              backgroundColor: colors.shell,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <Pressable
            onPress={() => setAgreed((v) => !v)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed }}
            style={styles.agreeRow}
          >
            <View
              style={[
                styles.checkbox,
                {
                  backgroundColor: agreed ? colors.primary : 'transparent',
                  borderColor: agreed ? colors.primary : colors.border,
                },
              ]}
            >
              {agreed ? (
                <Text style={[styles.checkMark, { color: colors.onPrimary }]}>✓</Text>
              ) : null}
            </View>
            <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.text, flex: 1 }]}>
              I read and agree to the Terms of Service, Privacy Policy and Safety
              Disclaimer. I understand that KIP is not for emergency use and that
              routes and maps can be wrong.
            </Text>
          </Pressable>
          <TactileButton
            label={legalAccepted ? 'Continue' : 'Agree and Continue'}
            variant="primary"
            size="lg"
            fullWidth
            disabled={!agreed}
            onPress={handleAgree}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingBottom: KIP_SPACING.sm,
    gap: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  closeBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  tab: {
    flex: 1,
    minHeight: 36,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: KIP_SPACING.sm,
    gap: 12,
  },
  section: { gap: 4 },
  gateBar: {
    borderTopWidth: 1.5,
    paddingHorizontal: KIP_SPACING.lg,
    paddingTop: 12,
    gap: 10,
  },
  agreeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkMark: {
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 18,
  },
});
