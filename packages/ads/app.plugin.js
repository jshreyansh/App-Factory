/**
 * Expo config plugin for the factory's ads. In an app's app.json:
 *
 *   ["@app-factory/ads", {
 *     "iosAppId": "ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY",
 *     "androidAppId": "ca-app-pub-XXXXXXXXXXXXXXXX~ZZZZZZZZZZ",
 *     "trackingText": "Your choice lets Fotodrop show ads that fit you better. Fotodrop works the same either way."
 *   }]
 *
 * It wraps react-native-google-mobile-ads' own plugin with Google's SKAdNetwork list and the iOS
 * tracking prompt text, so each app only gives its AdMob app ids. The app ids are native settings:
 * changing them needs a new build. Without real ids it uses Google's sample app ids, which only
 * ever serve test ads. The ads SDK crashes at launch with no app id at all, so one is always set.
 */
// The library's plugin is an ES module build: its function sits on `default`.
const pluginModule = require("react-native-google-mobile-ads/app.plugin")
const googleMobileAds = pluginModule.default || pluginModule
const skAdNetworkItems = require("./skadnetwork")

const SAMPLE_APP_IDS = {
  ios: "ca-app-pub-3940256099942544~1458002511",
  android: "ca-app-pub-3940256099942544~3347511713",
}

module.exports = function withFactoryAds(config, props = {}) {
  const name = config.name || "This app"
  return googleMobileAds(config, {
    iosAppId: props.iosAppId || SAMPLE_APP_IDS.ios,
    androidAppId: props.androidAppId || SAMPLE_APP_IDS.android,
    // Wait for consent before the SDK measures anything.
    delayAppMeasurementInit: true,
    skAdNetworkItems,
    userTrackingUsageDescription:
      props.trackingText ||
      `Your choice lets ${name} show ads that fit you better. ${name} works the same either way.`,
  })
}
