package com.ruvceski.hive.localprinter

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import java.io.IOException
import java.net.Socket

/**
 * A socket on the Wi-Fi, also when it has no internet (the device's own network) and Android would
 * send everything else through mobile data.
 */
@Throws(IOException::class)
internal fun wifiSocket(context: Context): Socket {
  val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
  @Suppress("DEPRECATION")
  val wifi = manager.allNetworks.firstOrNull {
    manager.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
  }
  return wifi?.socketFactory?.createSocket() ?: Socket()
}
