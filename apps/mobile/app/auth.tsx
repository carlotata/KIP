import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useKipTheme } from '../src/theme/ThemeProvider';
import { KIP_RADII, KIP_SPACING, KIP_TYPOGRAPHY } from '../src/theme/tokens';
import { useKipStore } from '../src/store/useKipStore';
import { KipMascot } from '../src/components/KipMascot';
import {
  InsetGroupedSection,
  SegmentedControl,
  TactileButton,
} from '../src/components/KipUI';
import { loginWithApi, registerWithApi } from '../src/services/apiClient';

export default function AuthModalScreen() {
  const { colors } = useKipTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const upgradeGuestToRegistered = useKipStore((s) => s.upgradeGuestToRegistered);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const profile =
        mode === 'register'
          ? await registerWithApi({
              email: email.trim(),
              username: username.trim().toLowerCase(),
              displayName: displayName.trim() || username.trim(),
              password,
            })
          : await loginWithApi({
              email: email.trim(),
              password,
            });

      upgradeGuestToRegistered(profile);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top + 16, 28),
            paddingBottom: Math.max(insets.bottom + 24, 32),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <KipMascot state="idle" size={72} />
          <Text style={[KIP_TYPOGRAPHY.title1, { color: colors.text, marginTop: 12 }]}>
            {mode === 'login' ? 'Sign In to KIP' : 'Create KIP Account'}
          </Text>
          <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.textMuted, textAlign: 'center' }]}>
            Optional cloud sync to Neon PostgreSQL. All Guest journeys stay safe on this device.
          </Text>
        </View>

        <SegmentedControl<'login' | 'register'>
          options={[
            { label: 'Sign In', value: 'login' },
            { label: 'Create Account', value: 'register' },
          ]}
          value={mode}
          onChange={(v) => {
            setMode(v);
            setErrorMsg(null);
          }}
        />

        <InsetGroupedSection title="Credentials">
          <View style={styles.fieldWrap}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email address"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[styles.input, { color: colors.text }]}
            />
          </View>

          {mode === 'register' ? (
            <>
              <View style={styles.fieldWrap}>
                <TextInput
                  value={username}
                  onChangeText={setUsername}
                  placeholder="Username (lowercase, e.g. kip_explorer)"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={[styles.input, { color: colors.text }]}
                />
              </View>
              <View style={styles.fieldWrap}>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Display name"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { color: colors.text }]}
                />
              </View>
            </>
          ) : null}

          <View style={styles.fieldWrap}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder={
                mode === 'register'
                  ? 'Password (12+ chars, upper, lower, number)'
                  : 'Password'
              }
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              style={[styles.input, { color: colors.text }]}
            />
          </View>
        </InsetGroupedSection>

        {errorMsg ? (
          <Text style={[KIP_TYPOGRAPHY.footnote, { color: colors.danger, paddingHorizontal: 4 }]}>
            {errorMsg}
          </Text>
        ) : null}

        <TactileButton
          label={
            loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In & Sync'
                : 'Create Account & Migrate Guest Data'
          }
          onPress={() => void handleSubmit()}
          disabled={loading || !email.trim() || !password}
        />

        <TactileButton
          label="Cancel"
          variant="ghost"
          onPress={() => router.back()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: KIP_SPACING.lg,
    gap: KIP_SPACING.lg,
  },
  hero: {
    alignItems: 'center',
    gap: 6,
  },
  fieldWrap: {
    paddingHorizontal: KIP_SPACING.lg,
    paddingVertical: 4,
    minHeight: 48,
    justifyContent: 'center',
  },
  input: {
    fontSize: 15,
    paddingVertical: 10,
    borderRadius: KIP_RADII.sm,
  },
});
