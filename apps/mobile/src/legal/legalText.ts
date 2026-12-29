export const LEGAL_UPDATED_AT = '29 December 2026';

export interface LegalSection {
  heading: string;
  body: string;
}

export type LegalDocId = 'terms' | 'privacy' | 'safety';

export const LEGAL_DOCS: Array<{ id: LegalDocId; title: string; short: string }> = [
  { id: 'terms', title: 'Terms of Service', short: 'Terms' },
  { id: 'privacy', title: 'Privacy Policy', short: 'Privacy' },
  { id: 'safety', title: 'Safety Disclaimer', short: 'Safety' },
];

/**
 * Plain-language terms for KIP. This text is not legal advice. It records the
 * limits of an offline navigation app so the user knows the risk before use.
 */
export const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: '1. Agreement',
    body: 'By installing or using KIP (Knowledgeable Intelligent Pathfinder), you agree to these Terms of Service, the Privacy Policy and the Safety Disclaimer. If you do not agree, do not use the app and uninstall it.',
  },
  {
    heading: '2. What KIP is',
    body: 'KIP is an offline map viewer, a GPS trip recorder and an on-device assistant. It stores map tiles, places and trips on your phone. KIP is a personal tool for general orientation and trip keeping. It is not a certified navigation device.',
  },
  {
    heading: '3. Not for emergency or safety-critical use',
    body: 'Do not rely on KIP for emergency response, rescue, marine or aviation navigation, mountain safety, medical decisions or any use where a wrong position or route can cause injury or death. Always carry a backup method and follow local advice.',
  },
  {
    heading: '4. Your responsibilities',
    body: 'You must obey traffic and land-access laws. Do not operate the app while driving. Check every route against the real world before you follow it. You are responsible for your own safety, for your device, for the data cost of downloads and for the content you record.',
  },
  {
    heading: '5. Map data and accuracy',
    body: 'Map data comes from OpenStreetMap contributors under the ODbL licence. Positions come from your phone GPS and can be wrong by many metres, especially indoors, in cities and under trees. Map data can be incomplete, old or wrong. KIP gives no guarantee of accuracy, completeness or fitness for a purpose.',
  },
  {
    heading: '6. Routes are estimates',
    body: 'KIP builds routes on your phone from a simplified road graph saved with your map pack. It has no live traffic or road closures, and a route can miss a road, a turn or a one-way rule. Every route is an estimate only. Never treat a KIP route as a safe or legal path.',
  },
  {
    heading: '7. Offline maps and third-party servers',
    body: 'Map packs, download area search and app updates use free community servers such as OpenFreeMap, the Overpass API, Photon, OpenStreetMap Nominatim, GitHub and Vercel. Expanding a short Google Maps link also uses Google. Those servers can be slow, limited or offline. A download can fail or stop part way. KIP is not responsible for third-party availability, data cost or storage limits.',
  },
  {
    heading: '8. Local AI',
    body: 'AI replies come from optional models that run on your phone. Replies can be wrong or out of date. AI output is not professional advice of any kind. Check anything important yourself.',
  },
  {
    heading: '9. No warranty',
    body: 'KIP is provided "as is" and "as available", without warranties of any kind, express or implied, to the extent the law allows. This includes implied warranties of merchantability, fitness for a particular purpose and non-infringement.',
  },
  {
    heading: '10. Limitation of liability',
    body: 'To the extent the law allows, the KIP authors and contributors are not liable for indirect, incidental, special or consequential loss, or for lost data, lost trips, missed journeys, injury, property damage or wasted cost that comes from use of or inability to use the app. Where liability cannot be excluded, it is limited to the amount you paid for KIP, which is zero.',
  },
  {
    heading: '11. Indemnity',
    body: 'You agree to indemnify and hold harmless the KIP authors and contributors from claims, losses and costs that come from your use of the app, your content or your breach of these terms or of any law.',
  },
  {
    heading: '12. Your data and your device',
    body: 'You are responsible for backups and for the storage on your device. Uninstalling KIP or deleting a map region removes local data and cannot be undone. See the Privacy Policy for how data is handled.',
  },
  {
    heading: '13. Changes and termination',
    body: 'KIP can change, pause or stop any part of the app, including free map sources and updates. These terms can be updated; the date at the top shows the current version. Continued use after a change means you accept the new terms.',
  },
  {
    heading: '14. Governing law and contact',
    body: 'These terms are governed by the laws of the Republic of the Philippines, without regard to conflict-of-law rules. If a part of these terms is invalid, the rest stays in force. For legal questions, open an issue at github.com/carlotata/KIP.',
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Short version',
    body: 'KIP keeps your maps, places, trips and AI chats on your phone. KIP has no account, no ads, no analytics and no tracking. KIP does not sell your data.',
  },
  {
    heading: '2. Location',
    body: 'KIP uses your location only after you allow it. It uses location to show your position on the map, to record a trip, and to center a map download. With background location allowed, KIP records your trip while the screen is off.',
  },
  {
    heading: '3. What stays on the device',
    body: 'Trip records, track points, saved places, privacy zones, downloaded map regions, settings and AI chat history stay in the app storage on your phone. They are not uploaded to KIP.',
  },
  {
    heading: '4. When the app uses the internet',
    body: 'A few actions use the internet, and those servers see your IP address and the request: map tiles and map style from OpenFreeMap, roads and places from the Overpass API, area lookup from Photon and OpenStreetMap Nominatim, the app update check and APK file from GitHub, and the update manifest from Vercel. The update check runs when the app starts. If you paste a short Google Maps link, your phone contacts Google to expand it, and Photon or Nominatim if the link has no coordinates. Every other use, such as destination search, routing, navigation, trip recording and the AI guide, stays on your phone and works with no internet. KIP sends no account data and no trip data with those requests.',
  },
  {
    heading: '5. AI models',
    body: 'Optional AI models download once. Prompts and replies are processed on your phone. KIP does not send them to a server.',
  },
  {
    heading: '6. Permissions',
    body: 'KIP asks for location, notifications and permission to start the app installer. You can refuse or withdraw any permission in your phone settings. If you turn off location, trip tracking and the position dot stop working.',
  },
  {
    heading: '7. Children',
    body: 'KIP is not directed to children under 13. Do not use the app if you are under 13.',
  },
  {
    heading: '8. Delete your data',
    body: 'Delete a map region in the app to remove its tiles. Uninstall KIP to remove all local data. KIP keeps no server copy, so nothing else must be deleted.',
  },
  {
    heading: '9. Security',
    body: 'Data is protected by your phone lock and app sandbox. No system is fully secure. Keep your device locked and updated.',
  },
  {
    heading: '10. Changes and contact',
    body: 'This policy can change; the date at the top shows the current version. For privacy questions, open an issue at github.com/carlotata/KIP.',
  },
];

export const SAFETY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Read this before you navigate',
    body: 'KIP helps you find your way. It cannot keep you safe. Every route, distance and position can be wrong. You alone decide what to do with the information.',
  },
  {
    heading: '2. GPS is not exact',
    body: 'Phone GPS can be off by 5 to 100 metres. It fails in tunnels, basements, dense cities and thick forest. It can point you to the wrong side of a river, road or cliff.',
  },
  {
    heading: '3. Maps can be old or incomplete',
    body: 'OpenStreetMap data is made by volunteers. Roads can be missing, closed, private or unsafe. Trails can be gone. A shape on the screen is not proof that a path exists.',
  },
  {
    heading: '4. Routes are grid estimates',
    body: 'KIP routing uses a simplified grid, not real roads. It gives no street names and no turn-by-turn road guidance. Use the map, your eyes and local signs. Do not walk or drive into a hazard to follow the line.',
  },
  {
    heading: '5. Trips and workouts',
    body: 'Distance, speed and elevation are estimates from GPS and phone sensors. Do not use them for medical, training or safety decisions.',
  },
  {
    heading: '6. Battery and device limits',
    body: 'GPS, the screen and map downloads use a lot of battery and storage. A dead phone is not a map. Carry a power bank, a paper map or a second device when you go far.',
  },
  {
    heading: '7. Emergencies',
    body: 'KIP has no emergency call or rescue feature and works without a network. In an emergency, call your local emergency number as soon as you have a signal.',
  },
  {
    heading: '8. Assumption of risk',
    body: 'You accept the risk of using an offline app for travel and outdoor activity. To the extent the law allows, you release the KIP authors and contributors from claims for loss or injury that comes from that use.',
  },
  {
    heading: '9. Map attribution',
    body: 'Map data © OpenStreetMap contributors, available under the Open Database Licence (ODbL). KIP shows this attribution on the map and in saved regions.',
  },
];

export function getLegalSections(doc: LegalDocId): LegalSection[] {
  if (doc === 'privacy') return PRIVACY_SECTIONS;
  if (doc === 'safety') return SAFETY_SECTIONS;
  return TERMS_SECTIONS;
}

export function getLegalTitle(doc: LegalDocId): string {
  return LEGAL_DOCS.find((d) => d.id === doc)?.title ?? 'Legal';
}

export function parseLegalDoc(value: unknown): LegalDocId {
  return value === 'privacy' || value === 'safety' ? value : 'terms';
}
