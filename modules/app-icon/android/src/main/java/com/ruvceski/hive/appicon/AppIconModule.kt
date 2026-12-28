package com.ruvceski.hive.appicon

import android.content.ComponentName
import android.content.Context
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.pm.PackageManager.ComponentEnabledSetting
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class UnknownIconException(id: String) :
  CodedException("ERR_APP_ICON_UNKNOWN", "This build has no icon \"$id\"", null)

/**
 * The icon on the phone is the one launcher entry that is on, out of those that
 * plugins/with-android-app-icons.js writes into the manifest (docs/decisions/0011).
 */
class AppIconModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AppIcon")

    /** True when the icon changed, false when it was there already. */
    AsyncFunction("set") { id: String -> set(id) }
  }

  private fun set(id: String): Boolean {
    val packages = context.packageManager
    val entries = entries(packages)
    val chosen = entries.find { it.name.endsWith("$ENTRY$id") } ?: throw UnknownIconException(id)
    // The chosen one first: there is never a moment without an icon.
    val changes = (listOf(chosen) + (entries - chosen))
      .filter { isOn(packages, it) != (it === chosen) }
      .map { ComponentName(it.packageName, it.name) to (it === chosen) }
    if (changes.isEmpty()) return false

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
    return true
  }

  private fun entries(packages: PackageManager): List<ActivityInfo> =
    packages.getPackageInfo(
      context.packageName,
      PackageManager.GET_ACTIVITIES or PackageManager.MATCH_DISABLED_COMPONENTS
    ).activities.orEmpty().filter { it.targetActivity != null && it.name.contains(ENTRY) }

  private fun isOn(packages: PackageManager, entry: ActivityInfo): Boolean =
    when (packages.getComponentEnabledSetting(ComponentName(entry.packageName, entry.name))) {
      PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> entry.enabled
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      else -> false
    }

  private fun state(on: Boolean): Int =
    if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
    else PackageManager.COMPONENT_ENABLED_STATE_DISABLED

  private companion object {
    /** The names of the entries: `<package>.logo.<id>`. */
    const val ENTRY = ".logo."
  }
}
