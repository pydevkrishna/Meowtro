# Meowtro Mobile App (Expo React Native)

Ad-free, offline-first Delhi NCR Metro app built for Android APK sideloading.

## Preview Live on Your Phone

```powershell
cd mobile
npx expo start
```

Scan the QR code with the **Expo Go** app on Android (make sure your phone and PC are on the same Wi-Fi).

## Build a Sideloadable Android `.apk` (No Android Studio Needed)

`eas.json` is preconfigured with a `preview` profile that builds an internal `.apk`:

```powershell
npm install -g eas-cli
eas login
cd mobile
eas build -p android --profile preview
```

Once the cloud build finishes, EAS gives you a direct `.apk` download link/QR code to install straight onto your Android phone.
