package com.ruvceski.hive.localprinter

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import java.net.Inet4Address

internal data class FoundDevice(val name: String, val host: String, val port: Int)

/** Looks for one kind of device on the network by the service it announces (mDNS). */
internal class NetworkSearch(context: Context, private val serviceType: String) {
  private val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager

  /**
   * Everything that answers within `timeoutMs`. With `settleMs`, the search ends once nothing new came
   * for that long after the first answer: for a kind of device a home has one of.
   */
  suspend fun find(timeoutMs: Long, settleMs: Long? = null): List<FoundDevice> {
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
    nsd.discoverServices(serviceType, NsdManager.PROTOCOL_DNS_SD, listener)
    try {
      withTimeoutOrNull(timeoutMs) {
        // One after another: older Android versions refuse two at the same time.
        while (true) {
          val service = when {
            settleMs == null || found.isEmpty() -> services.receive()
            else -> withTimeoutOrNull(settleMs) { services.receive() } ?: break
          }
          resolve(service)?.let { found[it.host] = it }
        }
      }
    } finally {
      // Throws when the search never started.
      runCatching { nsd.stopServiceDiscovery(listener) }
    }
    return found.values.toList()
  }

  // The replacement (registerServiceInfoCallback) needs Android 14; Hive runs on Android 8.
  @Suppress("DEPRECATION")
  private suspend fun resolve(service: NsdServiceInfo): FoundDevice? {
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
    val address = info.host as? Inet4Address ?: return null
    if (!LanAddress.isLocal(address)) return null
    return FoundDevice(info.serviceName, address.hostAddress ?: return null, info.port)
  }

  private companion object {
    const val RESOLVE_TIMEOUT_MS = 3_000L
  }
}
