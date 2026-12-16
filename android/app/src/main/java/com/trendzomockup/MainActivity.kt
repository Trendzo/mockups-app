package com.trendzomockup

import android.os.Bundle
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "TrendzoMockup"

  /**
   * Keeps inputs above the keyboard on every screen.
   *
   * Android 15+ (and always on Android 16 with targetSdk 36) forces edge-to-edge, which makes the
   * manifest's `adjustResize` a no-op: the window no longer shrinks, so the keyboard covers whatever
   * is at the bottom (chat composer, footers, form fields). We restore the old behaviour by padding
   * the content view by the keyboard's height; the layout then shrinks above the keyboard and
   * focused fields scroll into view as they did under `adjustResize`.
   *
   * The padding is the IME inset only. Status/navigation bar insets are left to
   * react-native-safe-area-context (the insets are passed through untouched), and when the keyboard
   * is hidden the padding is 0, so nothing changes.
   */
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      view.setPadding(view.paddingLeft, view.paddingTop, view.paddingRight, keyboard)
      insets
    }
    ViewCompat.requestApplyInsets(content)
  }

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
