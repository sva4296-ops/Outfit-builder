# Outfit Builder

iOS and Android app: users photograph their own clothes, dress a 2D mannequin with them, save outfits and get
suggestions. The mannequin wearing the user's own clothes is the core.

## Working with the user

- Reply in Romanian, short and concrete. Code, comments and commit messages are in English.
- Do not commit, push or run native builds. Give the exact commands; type checks, tests and JS bundles are fine to run.
- The user tests in the same iOS simulator. Look before tapping, and do not change their clothes or outfits.
- This repository is public: no keys, personal data or real clothing photos in it.

## Commands

- `yarn start`: Metro for the development build (not Expo Go).
- `yarn typecheck` and `yarn test`: run both after every change.
- `npx expo export -p ios` and `-p android`: check that both bundles still build.
- `npx expo prebuild --clean`, then `yarn ios`: needed after changing `app.json`, icons, plugins or `modules/`.
- `eas build -p android --profile development --local`: development APK.
- `eas build -p android --profile preview --local`: APK for testers, works without Metro.

`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` live in `.env.local`, which git ignores.
EAS builds read them from the EAS environment named in `eas.json`.

## Stack

Expo SDK 58 with generated native folders (`ios/` and `android/` are never edited or committed), TypeScript strict,
Expo Router with native tabs, NativeWind, Skia, Reanimated, Gesture Handler, expo-sqlite, Supabase, i18next.
Check the documentation of the installed version instead of relying on memory.

## Where things are

- `src/app`: routes only, each renders a file from `src/screens`.
- `src/components/artwork.tsx`: draws every garment and the dressed mannequin.
- `src/components/opening.tsx`: the launch animation. It starts from the same logo and size as the splash in `app.json`.
- `src/data`: the drawn garments and shapes, on a shared 240 x 560 drawing space with its center at x = 120.
- `src/lib/wardrobe.tsx`: the one place screens read and change data through (`useWardrobe`).
- `src/lib/database.ts`: SQLite schema and queries. `sync.ts` and `cloud.ts`: sync with Supabase.
- `src/lib/outfit.ts`: categories, kinds, slots and which garments replace each other.
- `src/lib/suggest.ts`: outfit suggestions, plain TypeScript without AI.
- `src/lib/drape.ts`, `photo-traits.ts`, `logo.ts`: what is read from a photo (outline, colors, sleeves, logo).
- `modules/garment-cutout`: native module that separates the garment from its background.
- `supabase/migrations`: SQL the user runs by hand in the Supabase dashboard.

## Code rules

- The simplest code that works. No `any`, no leftover `console.log`, no new dependency for a few lines.
- `TouchableOpacity`, never `Pressable`.
- Import through `@/`. Files covered by tests import values with a relative path and `.ts`, because Node runs them directly.
- Hermes lacks some newer methods, such as `toSorted`. Use them only in tests.
- Every text is in both `src/locales/ro.ts` and `en.ts`. A test checks that the keys match and are used.
- Never edit a shipped entry of `MIGRATIONS` in `database.ts`, add a new one.
- A new synced column goes in `COLUMNS` in `sync.ts`, and the trigger of its table must notice its changes.
- Photo paths in the database are relative to the documents folder.
- A known limit is marked with a `shortcut:` comment that says when to upgrade.

## Product decisions

- Clothes from photos appear as drawings, with the color and logo from the photo. Only the drawing's details and the logo
  are stored, never the photo or its cutout. Clothes added before this rule keep their photos.
- The garment is recognized by its outline (tops, trousers, shorts). The user picks zip, hood and the rest.
- The background is removed only behind the scenes. Do not show the cutout or mention it when adding clothes.
- One top or hoodie at a time; jackets and coats go over it. A male mannequin is not offered dresses and skirts.
- Wording about the body stays neutral: never show BMI, an ideal weight or comments about the body.
- Each signed-in user has a separate database file. What the mannequin wears right now stays on the phone.
- Out of scope: analytics, social features, shopping links, weather, 3D and on-device language models.
