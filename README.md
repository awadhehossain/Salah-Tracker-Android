# Salah Tracker for Android

The Android app version of [Salah Tracker](https://salah-tracker-wu53.vercel.app), a tracker for the five daily prayers.
It is the same React app as the website, packaged as a native Android app with [Capacitor](https://capacitorjs.com), and it uses the **same Firebase project**: sign in with the same Google account and your ticks sync live between the phone and the website.

Website repo: [awadhehossain/Salah-Tracker](https://github.com/awadhehossain/Salah-Tracker)

## What the app adds to the website

- **Native Google sign-in** with Android's account picker. Google blocks web pop-up sign-in inside apps, so the app signs in natively and passes the credential to Firebase.
- **Prayer-time notifications.** Times are calculated on the phone for your location. A notification arrives at each prayer time for the next 7 days, and you can choose which prayers to be reminded about.
  - Each notification has a **Mark as prayed** button that ticks the prayer for you.
  - Reminders are rescheduled every time you open the app.
- **Feels like a real app:**
  - App icon and splash screen.
  - Edge-to-edge layout that stays clear of the status and navigation bars, with system-bar icons that follow dark or light mode.
  - The back button closes dialogs and menus first, then leaves the app.
  - Haptic feedback on every tick.
- **Works offline.** Fonts and code are bundled with the app, and Firestore caches your data and syncs when you're back online.
- **Weekly, monthly and yearly reports.** Open **Reports** from the top bar or the progress card. **Share PDF** creates the report and opens Android's share sheet, so you can save it to Drive or Files, send it on WhatsApp, or print it.
- **Everything else from the website:** year and month picker, calendar and list views, streaks, heatmap, stats, reports, Hijri date, the 3D sky, and guest mode.

**Stack:** React 19 · TypeScript · Vite · Three.js · Firebase Auth + Cloud Firestore · Capacitor 9 (`@capacitor-firebase/authentication`, `local-notifications`, `geolocation`, `haptics`, `app`, `splash-screen`, `filesystem`, `share`) · jsPDF

---

## Setup on a Windows PC

### 1. Install the tools (one time)

| Tool | Where | Check |
| --- | --- | --- |
| **Node.js 24 or newer** (Capacitor 9 needs it) | <https://nodejs.org>, LTS version | `node -v` |
| **Git** | <https://git-scm.com> | `git --version` |
| **Android Studio** (latest stable; includes the JDK and Android SDK) | <https://developer.android.com/studio> | opens without errors |

Open Android Studio once and let it finish its first-run setup, which downloads the Android SDK.

### 2. Get the code

```powershell
git clone https://github.com/awadhehossain/Salah-Tracker-Android.git
cd Salah-Tracker-Android
npm install
```

### 3. Add the Firebase web keys

The app uses the same six `VITE_FIREBASE_*` values as the website. Copy the example file and fill it in:

```powershell
copy .env.example .env.local
notepad .env.local
```

You'll find the values in Firebase console → Project settings → General → Your apps → **salah-tracker-web**. `.env.local` is git-ignored.

### 4. Register the Android app in Firebase (needed for Google sign-in)

1. **Get your debug SHA-1 fingerprint.** Run the project once in Android Studio (step 5) so the debug keystore exists, then run this in PowerShell:

   ```powershell
   & "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android
   ```

   Copy the line that starts with `SHA1:`. Alternatively, in Android Studio open the **Gradle** panel → `app` → Tasks → `android` → **signingReport**.
2. In the Firebase console, open **Project settings** → **General** → **Add app** → the **Android** icon.
3. Fill in:
   - **Package name:** `com.awadhehossain.salahtracker` (it must match exactly)
   - **App nickname:** `Salah Tracker Android`
   - **Debug signing certificate SHA-1:** paste the SHA-1 from step 1
4. Click **Register app** and download **`google-services.json`**.
5. Put it here: `android\app\google-services.json`. It's git-ignored, so it never goes to GitHub.
6. Google sign-in is already enabled in Authentication → Sign-in method, so there's nothing more to do there.

### 5. Build and run on your phone

```powershell
npm run android        # builds the web app and copies it into the Android project
npm run android:open   # opens the android folder in Android Studio
```

In Android Studio:

1. Wait for **Gradle sync** to finish (the first time takes a few minutes).
2. On your phone, open **Settings → About phone** and tap **Build number** 7 times. Then go to **Developer options** and turn on **USB debugging**.
3. Connect the phone by USB, accept the "Allow USB debugging" prompt, pick your phone at the top of Android Studio, and press **Run ▶**.

**After every code change:** run `npm run android`, then press **Run ▶** again.

### 6. Release build for Google Play

1. In `android/app/build.gradle`, raise `versionCode` (for example 1 → 2) and `versionName` for every upload.
2. In Android Studio choose **Build → Generate Signed App Bundle or APK → Android App Bundle**.
3. Create a new **upload keystore** (`.jks`). **Back it up and keep the passwords safe.** You need the same key for every future update. `*.jks` files are git-ignored.
4. Choose the **release** build variant. Android Studio writes the `.aab` file to `android/app/release/`.
5. In [Play Console](https://play.google.com/console), create the app and upload the `.aab`.
6. **Add the release fingerprints to Firebase**, or Google sign-in will fail for people who install from Play:
   - Play Console → your app → **Test and release → App integrity → App signing**. Copy the **SHA-1** of both the *App signing key certificate* and the *Upload key certificate*.
   - Add both in Firebase → Project settings → your Android app → **Add fingerprint**.
   - Download `google-services.json` again, replace the old one, and build again.

---

## How the reminders work

- After you allow location (approximate is enough) and notifications, the app calculates the next 7 days of prayer times on the phone, using the method and Asr setting you picked.
- It schedules one notification per prayer through Android's alarm manager. Nothing is sent to a server.
- Each time the app opens, it cancels the old reminders and schedules the next 7 days again. If you don't open the app for a week, the reminders stop until you open it again.
- **Precise timing is optional.** On Android 12 and newer, exact alarms need the *Alarms & reminders* permission. The app asks for it only when you tap **Allow precise timing**; without it, Android may deliver a reminder a few minutes late.
- Some phones (Xiaomi, Oppo, Vivo, some Samsung models) stop app alarms to save battery. If reminders don't arrive, open Android **Settings → Apps → Salah Tracker → Battery** and choose **Unrestricted**. On Xiaomi phones, also turn on **Autostart**.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `The Capacitor CLI requires NodeJS >=24.0.0` | Install Node.js 24 or newer and reopen the terminal. |
| "Google sign-in didn't work…" | The SHA-1 of the build you're running isn't in Firebase. Add it, download `google-services.json` again, run `npm run android`, and run the app again. |
| Gradle error mentioning `google-services.json` | The file is missing or in the wrong folder. It belongs in `android/app/`. |
| The app shows "This device" instead of "Synced" | `.env.local` was missing when you ran `npm run android`. Fill it in and run the command again. |
| No notifications | Check that notifications are allowed: Android Settings → Apps → Salah Tracker → Notifications. Also see the battery note above. |
| Notifications arrive a bit late | Tap **Allow precise timing** in Prayer time settings → Reminders. |
| Gradle sync says `incompatible version (AGP 9.4.1) of the Android Gradle plugin` | Your Android Studio is too old for this project. Update it (☰ → **Help → Check for Updates**), or build from the command line instead (see below). |
| `adb devices` shows an empty list | Use a data cable (some only charge), set the phone's USB mode to **File transfer**, and check that **USB debugging** is on. Or install the APK by copying it to the phone (see below). |

### Build the APK from the command line (no Android Studio needed)

```cmd
cd android
set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
gradlew.bat assembleDebug
```

If Android Studio is installed somewhere else (for example `D:\Android Studio`), point `JAVA_HOME` at the `jbr` folder inside it. The APK appears at `android\app\build\outputs\apk\debug\app-debug.apk`. Copy it to the phone and open it to install, or run `gradlew.bat installDebug` with the phone connected.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the web version in the browser |
| `npm run build` | Type-check and build the web app to `dist/` |
| `npm run android` | Build and copy into the Android project (`cap sync`) |
| `npm run android:open` | Open the Android project in Android Studio |
| `npm run android:assets` | Regenerate the app icon and splash from `assets/` |
| `npm run lint` | Lint with oxlint |

## Project structure (Android-specific parts)

```
capacitor.config.ts        app id, name, splash, system bars, plugin settings
assets/                    source images for the app icon and splash screen
android/                   the native Android project (open it in Android Studio)
  app/google-services.json   ← you add this (git-ignored)
  app/src/main/res/drawable/ic_stat_salah.xml   notification icon
src/lib/platform.ts        isNative: web or Android
src/lib/reminders.ts       prayer notifications: build, schedule, "Mark as prayed"
src/hooks/useReminders.ts  reminder settings + rescheduling on open/resume
src/lib/location.ts        approximate location (Android permission or browser)
src/lib/backButton.ts      Android back button: close dialogs/menus first
```

Hijri dates use the Umm al-Qura calendar and may differ by a day from local moon sighting.
