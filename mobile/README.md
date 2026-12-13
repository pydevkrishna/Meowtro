# Meowtro Mobile App (Expo React Native)

Delhi NCR Metro route planner, static 4K map, station timings, platforms, nearest metro finder, and arrival alarm.

## Preview Live on Your Phone

```powershell
cd mobile
npx expo start -c
```

Scan the QR code with the **Expo Go** app on Android.

## Get a Normal Installable `.apk` (No EAS Login Needed)

### Option 1: Free Cloud Build via GitHub Actions (Recommended)
A workflow is already included at `.github/workflows/build-apk.yml`.
1. Open your repo on GitHub (`https://github.com/pydevkrishna/Meowtro`) -> **Actions** tab.
2. Open the latest **Build Meowtro Android APK** run (or click **Run workflow**).
3. Download the **Meowtro-APK** artifact, unzip it, and install `app-release.apk` on your Android phone.

### Option 2: Build Locally with Android SDK + JDK 17
If you have JDK 17 and Android SDK (`ANDROID_HOME`) installed on your PC:
```powershell
cd mobile
npx expo prebuild --platform android
cd android
.\gradlew assembleRelease
```
The `.apk` will be at `mobile\android\app\build\outputs\apk\release\app-release.apk`.
