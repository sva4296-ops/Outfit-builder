const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const { addMetaDataItemToMainApplication, getMainApplicationOrThrow } = AndroidConfig.Manifest;
const KEY = 'com.google.mlkit.vision.DEPENDENCIES';

/**
 * Lets Google Play services fetch the segmentation model when the app is installed.
 * Set on the app, not in the module's manifest: expo-dev-launcher sets the same key for its
 * QR scanner, and only the app may replace it. `barcode_ui` keeps that scanner working.
 */
module.exports = (config) =>
  withAndroidManifest(config, (config) => {
    AndroidConfig.Manifest.ensureToolsAvailable(config.modResults);
    const application = getMainApplicationOrThrow(config.modResults);
    addMetaDataItemToMainApplication(application, KEY, 'barcode_ui,subject_segment');
    const item = application['meta-data'].find(({ $ }) => $['android:name'] === KEY);
    item.$['tools:replace'] = 'android:value';
    return config;
  });
