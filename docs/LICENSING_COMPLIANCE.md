# Licensing & Platform Compliance Checklist

> **Notice**: This checklist identifies licensing and app-store obligations for engineering and legal review. It does not constitute legal certification.

## 1. Geographical Data & Attribution
- **OpenStreetMap Data**: Licensed under **ODbL 1.0**. Visible attribution (`© OpenStreetMap contributors`) is rendered on the Map screen and stored on every `OfflineRegion` record.
- **Tile & Routing Pipeline**: KIP prohibits bulk-downloading public `tile.openstreetmap.org` servers. Production offline packs must be served from a self-hosted pipeline (e.g., Planetiler / Protomaps PMTiles + Valhalla/KIP graph builder) or a commercial provider whose license explicitly permits offline mobile caching.

## 2. On-Device AI Model Licenses
- Curated catalog tracks each model's license (`Apache-2.0` for Qwen2.5, `Llama-3.2-Community` for Llama 3.2) and displays it in Profile → AI Models before download.
- Verify regional/commercial redistribution terms for each model before publishing manifests.

## 3. Google Play & Apple App Store Requirements
- **Background Location Disclosure**: Both stores require an in-app prominent disclosure before requesting background location permission, plus a Play Console video demonstrating active GPS activity tracking with foreground notification.
- **Account Deletion**: Because KIP offers optional account registration, both Apple App Store (Guideline 5.1.1(v)) and Google Play require an in-app account deletion flow.
- **Privacy Manifests**: iOS builds must include `PrivacyInfo.xcprivacy` declaring required-reason APIs (file timestamps, disk space, user defaults).
