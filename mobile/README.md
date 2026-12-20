# SYRIAbnb on a phone, over your own Wi-Fi (Android)

An Android app (APK) that opens SYRIAbnb **from your laptop**. It works only while the phone and the laptop are on the
same Wi-Fi and the laptop's server is running. Nothing goes through the internet except the AI search, which the laptop
asks Gemini for.

## Use it

1. **On the laptop:** double-click `tools/start-lan-server.bat` (or run `python tools/lan_server.py`). It prints
   `On the phone, enter this address in the app: 192.168.x.x:8000`. Keep the window open.
   The first time, Windows asks whether to let Python use the network: choose **Allow** (private networks).
2. **On the phone:** install `mobile/out/SYRIAbnb-LAN.apk` (send it to the phone by USB, WhatsApp or Drive, open it,
   and allow "install from this source" when Android asks).
3. **Open the app**, type the address from step 1, press Connect. It remembers the address; next time it connects by itself.
   If it cannot connect it says so and lets you change the address.

The laptop's address can change when the router gives it a new one (a new day, a new Wi-Fi). Read it again in the
laptop's window and enter it in the app (open the app, then "Change address" while it connects).

## Things to know

- The laptop's server uses its own data in `~/bnb-lan-data` (never `backend/bnb.db`). `python tools/lan_server.py --fresh`
  starts again from the examples. Demo accounts: `guest@demo.test` and `host@demo.test`, password `demo12345`. The admin (`admin@demo.test`) has its own password: the server window prints it, and it is kept in `~/bnb-lan-data/admin-password.txt`.
- AI search and the assistant work when `backend/.env` holds the Gemini key.
- **Anyone on the same Wi-Fi can open the server** and sign in with those demo accounts. Use a network you trust.
- Messages (codes, alerts) only appear in the laptop window: nothing is sent.
- The app is a debug build, signed with a development key. That is fine for your own phone; it cannot go on Google Play.

## Build the APK again (after changing mobile/www/index.html or the app name)

`python mobile/build_apk.py` builds in `~/bnb-apk-build` (outside OneDrive) and writes `mobile/out/SYRIAbnb-LAN.apk`.
One-time setup: a JDK 21, and the Android command-line tools in `~/android-sdk` with the licences accepted and
`platform-tools`, `platforms;android-37.0`, `build-tools;37.0.0` installed:

```
sdkmanager --sdk_root=%USERPROFILE%\android-sdk --licenses
sdkmanager --sdk_root=%USERPROFILE%\android-sdk "platform-tools" "platforms;android-37.0" "build-tools;37.0.0"
```

The website itself is **not** inside the APK: it is served by the laptop, so a change to the app shows on the phone
as soon as you rebuild the website (`cd frontend && npm run build`) and reload. The APK only needs rebuilding when
`mobile/www/` changes.
