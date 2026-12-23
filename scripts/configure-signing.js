const fs = require("fs");

const gradlePath = "android/app/build.gradle";
let content = fs.readFileSync(gradlePath, "utf8");

// ۱- اضافه کردن signingConfigs (فقط اگه قبلاً اضافه نشده باشه)
if (!content.includes("signingConfigs {")) {
  content = content.replace(
    /android\s*\{/,
    `android {
    signingConfigs {
        release {
            storeFile file(System.getenv("KEYSTORE_PATH") ?: "release.keystore")
            storePassword System.getenv("SIGNING_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS")
            keyPassword System.getenv("SIGNING_PASSWORD")
        }
    }
`
  );
}

// ۲- وصل کردن همون امضا به بیلد release
if (!content.includes("signingConfig signingConfigs.release")) {
  content = content.replace(
    /(buildTypes\s*\{\s*release\s*\{)/,
    `$1
            signingConfig signingConfigs.release`
  );
}

// ۳- شماره‌ی نسخه رو خودکار از شماره‌ی اجرای GitHub Actions می‌گیریم
// (هر بار که Actions اجرا بشه، این عدد خودکار افزایش پیدا می‌کنه - دقیقاً چیزی که برای آپدیت لازمه)
const versionCode = process.env.BUILD_VERSION_CODE || "1";
const versionName = process.env.BUILD_VERSION_NAME || "1.0.0";
content = content.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
content = content.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

fs.writeFileSync(gradlePath, content);
console.log(`build.gradle patched — versionCode=${versionCode} versionName=${versionName}`);

// ۴- اجازه‌ی موقعیت مکانی برای بخش دویدن (GPS)
// افزونه‌ی GPS پس‌زمینه خودش «وجود GPS» رو اجباری اعلام می‌کنه و باعث می‌شه بازار اپ رو فقط برای گوشی‌های دارای GPS نشون بده.
// اینجا با tools:node="replace" اجباری بودنش رو برمی‌داریم (GPS هنوز استفاده می‌شه ولی اجباری نیست).
const manifestPath = "android/app/src/main/AndroidManifest.xml";
let manifest = fs.readFileSync(manifestPath, "utf8");
if (!manifest.includes('tools:node="replace"')) {
  if (!manifest.includes("xmlns:tools=")) manifest = manifest.replace("<manifest ", '<manifest xmlns:tools="http://schemas.android.com/tools" ');
  const need = (perm) => (manifest.includes(`android.permission.${perm}"`) ? "" : `    <uses-permission android:name="android.permission.${perm}" />\n`);
  const feats = ["android.hardware.location.gps", "android.hardware.location.network", "android.hardware.location"]
    .map((f) => `    <uses-feature android:name="${f}" android:required="false" tools:node="replace" />\n`).join("");
  manifest = manifest.replace("</manifest>", need("ACCESS_COARSE_LOCATION") + need("ACCESS_FINE_LOCATION") + need("VIBRATE") + feats + "</manifest>");
  fs.writeFileSync(manifestPath, manifest);
  console.log("AndroidManifest patched (location permissions, GPS not required)");
}

// ۵- ویدیوهای آفلاین توی پشتیبان‌گیری گوشی نرن و صدای اپ توسط ضبط‌کننده‌ی صفحه ضبط نشه
{
  let m = fs.readFileSync(manifestPath, "utf8");
  m = m.replace(/android:allowBackup="true"/, 'android:allowBackup="false"');
  if (!m.includes("allowAudioPlaybackCapture")) m = m.replace("<application", '<application android:allowAudioPlaybackCapture="false"');
  fs.writeFileSync(manifestPath, m);
}
