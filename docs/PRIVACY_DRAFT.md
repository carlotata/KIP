# KIP Privacy Policy (Draft — Requires Legal Review)

> **Notice**: This is an engineering draft documenting KIP's actual data practices. It is **not** a legal certification and must be reviewed by qualified legal counsel before App Store or Google Play publication.

## 1. Local-First Data Storage
KIP is designed to work without an internet connection or user account. In Guest Mode, all GPS tracks, saved places, offline maps, settings, and local AI chat history remain strictly on your device.

## 2. Location Data & Background GPS
- **Foreground Location**: Used to show your position on offline maps, calculate local routes, and detect arrival.
- **Background Location**: Activated **only** when you explicitly start recording a GPS activity or active navigation session. Android displays a persistent foreground notification while recording; iOS displays the system location indicator.
- **No Hidden Tracking**: KIP never collects location data in the background when you are not actively recording or navigating, and includes no third-party ad trackers or device fingerprinting.

## 3. Privacy Zones & Activity Visibility
- Recorded activities default to **Private**.
- Before sharing an activity publicly or with followers, KIP automatically trims start and end GPS coordinates falling within your enabled Privacy Zones.

## 4. On-Device AI
- KIP's AI assistant runs locally on your device using downloaded GGUF models.
- Prompts and local activity summaries are **never** sent to cloud AI providers when local inference fails or no model is loaded.

## 5. Optional Accounts, Deletion & Export
- Creating an account is optional and used only for cloud backup and social features.
- You can delete individual activities, clear local data, or delete your registered account and associated cloud records at any time.
