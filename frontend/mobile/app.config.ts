import type { ConfigContext, ExpoConfig } from "expo/config";
import { AndroidConfig, CodeGenerator, withAndroidManifest, withMainActivity } from "expo/config-plugins";

export default ({ config }: ConfigContext) => {
  const { name, slug } = config;
  if (!name || !slug) throw new Error("Укажите name и slug в app.json.");

  const appConfig: ExpoConfig = { ...config, name, slug };
  const googleServicesFile = process.env.GOOGLE_SERVICES_FILE;
  if (googleServicesFile) appConfig.android = { ...appConfig.android, googleServicesFile };

  const withHiddenDevButton = withAndroidManifest(appConfig, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    AndroidConfig.Manifest.addMetaDataItemToMainApplication(application, "EXDevMenuShowFloatingActionButton", "false");
    return mod;
  });

  return withMainActivity(withHiddenDevButton, (mod) => {
    // Expo draws edge to edge. Apply system bars, cutouts and the keyboard to the
    // activity content before React lays out the tabs and scrollable screens.
    mod.modResults.contents = CodeGenerator.mergeContents({
      src: mod.modResults.contents,
      tag: "sto-window-insets",
      anchor: /super\.onCreate\(null\)/,
      offset: 1,
      comment: "//",
      newSrc: `    val content = findViewById<android.view.View>(android.R.id.content)
    content.setBackgroundColor(android.graphics.Color.parseColor("#F5F5F5"))
    androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(content) { view, windowInsets ->
      val safeArea = windowInsets.getInsets(
        androidx.core.view.WindowInsetsCompat.Type.systemBars() or
          androidx.core.view.WindowInsetsCompat.Type.displayCutout() or
          androidx.core.view.WindowInsetsCompat.Type.ime()
      )
      view.setPadding(safeArea.left, safeArea.top, safeArea.right, safeArea.bottom)
      windowInsets
    }
    androidx.core.view.ViewCompat.requestApplyInsets(content)`,
    }).contents;
    return mod;
  });
};
