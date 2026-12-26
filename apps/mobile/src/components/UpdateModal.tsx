import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useKipTheme } from '../theme/ThemeProvider';
import {
  KIP_BORDER_WIDTH,
  KIP_RADII,
  KIP_SPACING,
  KIP_TABULAR_NUMS,
  KIP_TYPOGRAPHY,
} from '../theme/tokens';
import {
  cancelApkUpdateDownload,
  checkForAppUpdate,
  checkForOtaUpdate,
  downloadAndInstallApkUpdate,
  fetchAndApplyOtaUpdate,
  getCurrentAppVersion,
  type AppReleaseInfo,
} from '../services/appUpdater';
import {
  CheckCircleIcon,
  CloseIcon,
  DownloadIcon,
  RefreshIcon,
  UpdateIcon,
} from './KipIcons';
import { KipBadge, TactileButton, TactilePressable } from './KipUI';

export interface UpdateModalProps {
  visible: boolean;
  onClose: () => void;
}

type ModalPhase =
  | 'checking'
  | 'ota-available'
  | 'ota-applying'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'installed'
  | 'error';

export function UpdateModal({ visible, onClose }: UpdateModalProps) {
  const { colors } = useKipTheme();
  const [phase, setPhase] = useState<ModalPhase>('checking');
  const [release, setRelease] = useState<AppReleaseInfo | null>(null);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runCheck = useCallback(async () => {
    setPhase('checking');
    setErrorMsg(null);
    setProgress(0);
    try {
      const ota = await checkForOtaUpdate();
      if (ota.isAvailable) {
        setPhase('ota-available');
        return;
      }
      const info = await checkForAppUpdate({ notifyIfAvailable: true });
      setRelease(info);
      setPhase(info.hasUpdate ? 'available' : 'up-to-date');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to check for updates. Connect to Wi-Fi and try again.',
      );
      setPhase('error');
    }
  }, []);

  const handleApplyOta = async () => {
    setPhase('ota-applying');
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const res = await fetchAndApplyOtaUpdate();
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Instant update failed.');
      setPhase('error');
    }
  };

  useEffect(() => {
    if (visible) {
      void runCheck();
    }
  }, [visible, runCheck]);

  const handleDownloadAndInstall = async () => {
    if (!release) return;
    const url = release.apkDownloadUrl ?? release.htmlUrl;
    setPhase('downloading');
    setProgress(0);
    setErrorMsg(null);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const res = await downloadAndInstallApkUpdate(url, (fraction) => {
      setProgress(fraction);
    });

    if (res.ok) {
      setPhase('installed');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setErrorMsg(res.error ?? 'Update download failed.');
      setPhase('error');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  };

  const handleClose = async () => {
    if (phase === 'downloading') {
      await cancelApkUpdateDownload();
    }
    onClose();
  };

  const currentVersion = release?.currentVersion ?? getCurrentAppVersion();
  const sizeMb =
    release?.apkSizeBytes != null
      ? `${(release.apkSizeBytes / 1_000_000).toFixed(1)} MB`
      : null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => void handleClose()}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderBottomColor: colors.shellShadow,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View
              style={[
                styles.iconTile,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <UpdateIcon size={22} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[KIP_TYPOGRAPHY.title2, { color: colors.text }]}>
                KIP App Update
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.footnote,
                  KIP_TABULAR_NUMS,
                  { color: colors.textSecondary, marginTop: 2 },
                ]}
              >
                Installed v{currentVersion} · In-place upgrade
              </Text>
            </View>
            <TactilePressable
              onPress={() => void handleClose()}
              haptic="light"
              accessibilityLabel="Close update modal"
              contentStyle={[
                styles.closeBtn,
                {
                  backgroundColor: colors.surfaceContainerHigh,
                  borderColor: colors.border,
                },
              ]}
            >
              <CloseIcon size={16} color={colors.text} />
            </TactilePressable>
          </View>

          {/* Body */}
          {phase === 'checking' || phase === 'ota-applying' ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text
                style={[
                  KIP_TYPOGRAPHY.body,
                  { color: colors.textSecondary, marginTop: KIP_SPACING.md },
                ]}
              >
                {phase === 'ota-applying'
                  ? 'Downloading & applying instant update...'
                  : 'Checking for instant & release updates...'}
              </Text>
            </View>
          ) : phase === 'ota-available' ? (
            <View style={styles.availableWrap}>
              <KipBadge label="Instant OTA Update Ready" tone="success" />
              <Text style={[KIP_TYPOGRAPHY.body, { color: colors.text }]}>
                A lightweight UI &amp; feature update is ready. Applies in seconds
                without downloading a full APK.
              </Text>
              <View style={styles.actionsRow}>
                <TactileButton
                  label="Later"
                  variant="secondary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Apply Instantly"
                  variant="primary"
                  size="md"
                  icon={<DownloadIcon size={16} color={colors.onPrimary} />}
                  onPress={() => void handleApplyOta()}
                  style={{ flex: 1.4 }}
                />
              </View>
            </View>
          ) : phase === 'up-to-date' ? (
            <View style={styles.centerBox}>
              <View
                style={[
                  styles.statusCircle,
                  { backgroundColor: colors.primaryContainer },
                ]}
              >
                <CheckCircleIcon size={28} color={colors.primary} filled />
              </View>
              <Text
                style={[
                  KIP_TYPOGRAPHY.title2,
                  { color: colors.text, marginTop: KIP_SPACING.md },
                ]}
              >
                You&apos;re Up to Date
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  {
                    color: colors.textSecondary,
                    textAlign: 'center',
                    marginTop: 6,
                  },
                ]}
              >
                KIP v{currentVersion} is the latest release. Your offline maps,
                journeys, and AI models stay intact across updates.
              </Text>
              <View style={styles.actionsRow}>
                <TactileButton
                  label="Re-check"
                  variant="secondary"
                  size="md"
                  icon={<RefreshIcon size={16} color={colors.text} />}
                  onPress={() => void runCheck()}
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Done"
                  variant="primary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : phase === 'available' && release ? (
            <View style={styles.availableWrap}>
              <View style={styles.versionRow}>
                <KipBadge
                  label={`v${release.currentVersion} → v${release.latestVersion}`}
                  tone="success"
                />
                {sizeMb ? <KipBadge label={sizeMb} tone="neutral" /> : null}
              </View>

              <ScrollView
                style={[
                  styles.notesBox,
                  {
                    backgroundColor: colors.surfaceContainerHigh,
                    borderColor: colors.border,
                  },
                ]}
                contentContainerStyle={{ padding: KIP_SPACING.md }}
              >
                <Text
                  style={[
                    KIP_TYPOGRAPHY.caption,
                    { color: colors.primary, marginBottom: 6 },
                  ]}
                >
                  WHAT&apos;S NEW IN {release.releaseName.toUpperCase()}
                </Text>
                <Text style={[KIP_TYPOGRAPHY.subhead, { color: colors.text }]}>
                  {release.releaseNotes}
                </Text>
              </ScrollView>

              <Text
                style={[
                  KIP_TYPOGRAPHY.footnote,
                  { color: colors.textSecondary },
                ]}
              >
                Updates in-place — no need to uninstall or re-download your
                offline regions.
              </Text>

              <View style={styles.actionsRow}>
                <TactileButton
                  label="Later"
                  variant="secondary"
                  size="md"
                  onPress={() => void handleClose()}
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Update Now"
                  variant="primary"
                  size="md"
                  icon={<DownloadIcon size={16} color={colors.onPrimary} />}
                  onPress={() => void handleDownloadAndInstall()}
                  style={{ flex: 1.4 }}
                />
              </View>
            </View>
          ) : phase === 'downloading' ? (
            <View style={styles.centerBox}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.title2,
                  KIP_TABULAR_NUMS,
                  { color: colors.primary },
                ]}
              >
                {Math.round(progress * 100)}%
              </Text>
              <View
                style={[
                  styles.progressTrack,
                  {
                    backgroundColor: colors.surfaceContainerHigh,
                    borderColor: colors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: colors.primary,
                      width: `${Math.max(6, Math.round(progress * 100))}%`,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  { color: colors.textSecondary, marginTop: KIP_SPACING.sm },
                ]}
              >
                Downloading KIP v{release?.latestVersion ?? ''} APK...
              </Text>
              <TactileButton
                label="Cancel"
                variant="secondary"
                size="md"
                onPress={() => void handleClose()}
                style={{ marginTop: KIP_SPACING.lg, minWidth: 140 }}
              />
            </View>
          ) : phase === 'installed' ? (
            <View style={styles.centerBox}>
              <View
                style={[
                  styles.statusCircle,
                  { backgroundColor: colors.primaryContainer },
                ]}
              >
                <CheckCircleIcon size={28} color={colors.primary} filled />
              </View>
              <Text
                style={[
                  KIP_TYPOGRAPHY.title2,
                  { color: colors.text, marginTop: KIP_SPACING.md },
                ]}
              >
                Installer Launched
              </Text>
              <Text
                style={[
                  KIP_TYPOGRAPHY.subhead,
                  {
                    color: colors.textSecondary,
                    textAlign: 'center',
                    marginTop: 6,
                  },
                ]}
              >
                Confirm the Android system prompt to update KIP in-place without
                uninstalling.
              </Text>
              <TactileButton
                label="Done"
                variant="primary"
                size="md"
                onPress={() => void handleClose()}
                style={{ marginTop: KIP_SPACING.lg, minWidth: 160 }}
              />
            </View>
          ) : (
            <View style={styles.centerBox}>
              <Text
                style={[
                  KIP_TYPOGRAPHY.headline,
                  { color: colors.danger, textAlign: 'center' },
                ]}
              >
                {errorMsg ?? 'Update check failed.'}
              </Text>
              <View style={styles.actionsRow}>
                <TactileButton
                  label="Open Releases"
                  variant="secondary"
                  size="md"
                  onPress={() =>
                    void Linking.openURL(
                      release?.htmlUrl ??
                        'https://github.com/carlotata/KIP/releases/latest',
                    )
                  }
                  style={{ flex: 1 }}
                />
                <TactileButton
                  label="Retry"
                  variant="primary"
                  size="md"
                  onPress={() => void runCheck()}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 15, 13, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: KIP_SPACING.lg,
  },
  card: {
    borderRadius: KIP_RADII.xl,
    borderWidth: KIP_BORDER_WIDTH,
    borderBottomWidth: 4,
    padding: KIP_SPACING.section,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.md,
    marginBottom: KIP_SPACING.lg,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: KIP_RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: KIP_RADII.sm,
    borderWidth: KIP_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    alignItems: 'center',
    paddingVertical: KIP_SPACING.md,
  },
  statusCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  availableWrap: {
    gap: KIP_SPACING.md,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: KIP_SPACING.sm,
    flexWrap: 'wrap',
  },
  notesBox: {
    maxHeight: 150,
    borderRadius: KIP_RADII.md,
    borderWidth: KIP_BORDER_WIDTH,
  },
  progressTrack: {
    width: '100%',
    height: 12,
    borderRadius: KIP_RADII.pill,
    borderWidth: KIP_BORDER_WIDTH,
    overflow: 'hidden',
    marginTop: KIP_SPACING.md,
  },
  progressFill: {
    height: '100%',
    borderRadius: KIP_RADII.pill,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: KIP_SPACING.sm,
    marginTop: KIP_SPACING.lg,
    width: '100%',
  },
});
