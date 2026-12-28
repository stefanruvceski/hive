package com.ruvceski.hive.appicon

import android.app.ActivityManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.pm.PackageManager.ComponentEnabledSetting
import android.content.res.Resources
import android.os.Build
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class UnknownIconException(id: String) :
  CodedException("ERR_APP_ICON_UNKNOWN", "This build has no icon \"$id\"", null)

/**
 * The icon on the phone is the one launcher entry that is on, out of those that
 * plugins/with-android-app-icons.js writes into the manifest (docs/decisions/0011).
 *
 * Android closes an app whose launcher entry is switched off, so the icon changes only when nobody
 * looks at Hive any more. The picture at Hive's launch, which an entry names in its meta-data, can
 * change at once.
 */
class AppIconModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private val main = Handler(Looper.getMainLooper())
  private val change = Runnable { wanted?.let { if (hasLeft()) changeTo(it) } }

  /** The icon to change to; null when it is there already. */
  @Volatile
  private var wanted: String? = null

  override fun definition() = ModuleDefinition {
    Name("AppIcon")

    AsyncFunction("setWhenLeft") { id: String ->
      val entry = entries().find { it.isFor(id) } ?: throw UnknownIconException(id)
      wanted = if (entry.isOn()) null else id
      showAtLaunch(entry)
    }.runOnQueue(Queues.MAIN)

    OnActivityEntersForeground { main.removeCallbacks(change) }
    OnActivityEntersBackground { main.postDelayed(change, LEFT_AFTER_MS) }
    OnDestroy { main.removeCallbacks(change) }
  }

  /** False while a file picker, a share sheet or a question of the phone is open on top of Hive. */
  private fun hasLeft(): Boolean {
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
    return manager.appTasks.mapNotNull { it.taskInfo }.all {
      it.numActivities <= 1 && it.topActivity?.packageName in listOf(null, context.packageName)
    }
  }

  /** Android remembers it from here on. Before Android 12 an app has one picture, from the manifest. */
  private fun showAtLaunch(entry: ActivityInfo) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    val style = entry.metaData?.getInt(LAUNCH_STYLE) ?: Resources.ID_NULL
    appContext.currentActivity?.splashScreen?.setSplashScreenTheme(style)
  }

  private fun changeTo(id: String) {
    // The chosen one first: there is never a moment without an icon.
    val changes = entries().sortedByDescending { it.isFor(id) }
      .filter { it.isOn() != it.isFor(id) }
      .map { ComponentName(it.packageName, it.name) to it.isFor(id) }

    val packages = context.packageManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      // All at once, so the launcher sees one change and not two.
      packages.setComponentEnabledSettings(
        changes.map { (name, on) -> ComponentEnabledSetting(name, state(on), PackageManager.DONT_KILL_APP) }
      )
    } else {
      changes.forEach { (name, on) ->
        packages.setComponentEnabledSetting(name, state(on), PackageManager.DONT_KILL_APP)
      }
    }
    wanted = null
  }

  private fun entries(): List<ActivityInfo> =
    context.packageManager.getPackageInfo(
      context.packageName,
      PackageManager.GET_ACTIVITIES or PackageManager.MATCH_DISABLED_COMPONENTS or PackageManager.GET_META_DATA
    ).activities.orEmpty().filter { it.targetActivity != null && it.name.contains(ENTRY) }

  private fun ActivityInfo.isFor(id: String) = name.endsWith("$ENTRY$id")

  private fun ActivityInfo.isOn(): Boolean =
    when (context.packageManager.getComponentEnabledSetting(ComponentName(packageName, name))) {
      PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> enabled
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      else -> false
    }

  private fun state(on: Boolean): Int =
    if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
    else PackageManager.COMPONENT_ENABLED_STATE_DISABLED

  private companion object {
    /** The names of the entries: `<package>.logo.<id>`. */
    const val ENTRY = ".logo."
    const val LAUNCH_STYLE = "com.ruvceski.hive.LAUNCH_STYLE"

    /** Long enough for the way out to be drawn, and for someone who comes right back. */
    const val LEFT_AFTER_MS = 1000L
  }
}
