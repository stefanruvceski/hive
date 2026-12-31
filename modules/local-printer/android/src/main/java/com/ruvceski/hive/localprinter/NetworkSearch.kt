package com.ruvceski.hive.localprinter

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import androidx.annotation.RequiresApi
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import java.net.Inet4Address
import java.net.InetAddress

internal data class FoundDevice(val name: String, val host: String, val port: Int)

/** `isHidden`: something announced itself, but no address this module may use came through. */
internal data class SearchResult(val devices: List<FoundDevice>, val isHidden: Boolean)

/** Looks for one kind of device on the network by the service it announces (mDNS). */
internal class NetworkSearch(private val context: Context, private val serviceType: String) {
  private val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager

  /**
   * Everything that answers within `timeoutMs`. With `settleMs`, the search ends once nothing new came
   * for that long after the first answer: for a kind of device a home has one of.
   */
  suspend fun find(timeoutMs: Long, settleMs: Long? = null): SearchResult {
    val services = Channel<NsdServiceInfo>(Channel.UNLIMITED)
    val listener = object : NsdManager.DiscoveryListener {
      override fun onServiceFound(service: NsdServiceInfo) {
        services.trySend(service)
      }

      override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
        services.close(SearchFailedException(errorCode))
      }

      override fun onDiscoveryStarted(serviceType: String) = Unit
      override fun onServiceLost(service: NsdServiceInfo) = Unit
      override fun onDiscoveryStopped(serviceType: String) = Unit
      override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) = Unit
    }
    val found = linkedMapOf<String, FoundDevice>()
    var isHidden = false
    val multicast = multicastLock()
    multicast?.acquire()
    try {
      nsd.discoverServices(serviceType, NsdManager.PROTOCOL_DNS_SD, listener)
      withTimeoutOrNull(timeoutMs) {
        // One after another: older Android versions refuse two at the same time.
        while (true) {
          val service = when {
            settleMs == null || found.isEmpty() -> services.receive()
            else -> withTimeoutOrNull(settleMs) { services.receive() } ?: break
          }
          isHidden = true
          resolve(service)?.let { found[it.host] = it }
        }
      }
    } finally {
      // Throws when the search never started.
      runCatching { nsd.stopServiceDiscovery(listener) }
      multicast?.release()
    }
    return SearchResult(found.values.toList(), isHidden && found.isEmpty())
  }

  /**
   * Before Android 14 an app has to ask for the answers of other devices itself: without this many
   * phones never hear them. From then on the system does it for an app that is on the screen.
   */
  private fun multicastLock(): WifiManager.MulticastLock? {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return null
    val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    return wifi.createMulticastLock("hive-search")
  }

  private suspend fun resolve(service: NsdServiceInfo): FoundDevice? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      withTimeoutOrNull(RESOLVE_TIMEOUT_MS) { watch(service) }
    } else {
      // The one answer may have come without the address, so it is asked for twice.
      resolveOnce(service) ?: resolveOnce(service)
    }

  /** A device may tell its IPv6 address first; this waits for the one that can be used. */
  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private suspend fun watch(service: NsdServiceInfo): FoundDevice? {
    val device = CompletableDeferred<FoundDevice?>()
    val callback = object : NsdManager.ServiceInfoCallback {
      override fun onServiceUpdated(info: NsdServiceInfo) {
        usable(info, info.hostAddresses)?.let { device.complete(it) }
      }

      override fun onServiceInfoCallbackRegistrationFailed(errorCode: Int) {
        device.complete(null)
      }

      override fun onServiceLost() = Unit
      override fun onServiceInfoCallbackUnregistered() = Unit
    }
    nsd.registerServiceInfoCallback(service, { it.run() }, callback)
    try {
      return device.await()
    } finally {
      // Throws when it was never registered.
      runCatching { nsd.unregisterServiceInfoCallback(callback) }
    }
  }

  @Suppress("DEPRECATION")
  private suspend fun resolveOnce(service: NsdServiceInfo): FoundDevice? {
    val resolved = CompletableDeferred<NsdServiceInfo?>()
    nsd.resolveService(
      service,
      object : NsdManager.ResolveListener {
        override fun onServiceResolved(info: NsdServiceInfo) {
          resolved.complete(info)
        }

        override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) {
          resolved.complete(null)
        }
      }
    )
    val info = withTimeoutOrNull(RESOLVE_TIMEOUT_MS) { resolved.await() } ?: return null
    return usable(info, listOfNotNull(info.host))
  }

  private fun usable(info: NsdServiceInfo, addresses: List<InetAddress>): FoundDevice? {
    val address = addresses.firstOrNull { it is Inet4Address && LanAddress.isLocal(it) }
    return address?.hostAddress?.let { FoundDevice(info.serviceName, it, info.port) }
  }

  private companion object {
    const val RESOLVE_TIMEOUT_MS = 3_000L
  }
}
