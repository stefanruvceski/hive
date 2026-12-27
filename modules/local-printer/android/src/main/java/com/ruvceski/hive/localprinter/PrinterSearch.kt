package com.ruvceski.hive.localprinter

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withTimeoutOrNull
import java.net.Inet4Address

internal data class FoundPrinter(val name: String, val host: String, val port: Int)

/** Looks for IPP printers on the network the way AirPrint and Android's own printing do (mDNS). */
internal class PrinterSearch(context: Context) {
  private val nsd = context.getSystemService(Context.NSD_SERVICE) as NsdManager

  /** Everything that answers within `timeoutMs`. */
  suspend fun find(timeoutMs: Long): List<FoundPrinter> {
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
    val found = linkedMapOf<String, FoundPrinter>()
    nsd.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener)
    try {
      withTimeoutOrNull(timeoutMs) {
        // One after another: older Android versions refuse two at the same time.
        for (service in services) resolve(service)?.let { found[it.host] = it }
      }
    } finally {
      // Throws when the search never started.
      runCatching { nsd.stopServiceDiscovery(listener) }
    }
    return found.values.toList()
  }

  // The replacement (registerServiceInfoCallback) needs Android 14; Hive runs on Android 8.
  @Suppress("DEPRECATION")
  private suspend fun resolve(service: NsdServiceInfo): FoundPrinter? {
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
    return FoundPrinter(info.serviceName, address.hostAddress ?: return null, info.port)
  }

  private companion object {
    const val SERVICE_TYPE = "_ipp._tcp."
    const val RESOLVE_TIMEOUT_MS = 3_000L
  }
}
