package com.ruvceski.hive.localprinter

import java.net.Inet4Address
import java.net.InetAddress

/** Addresses this module may connect to: numbers only (no names), and only on the local network. */
internal object LanAddress {
  /** Null when `host` is not such an address. */
  fun parse(host: String): Inet4Address? {
    val parts = host.split(".")
    if (parts.size != 4) return null
    val bytes = parts.map { part ->
      if (part.isEmpty() || part.length > 3 || !part.all { it in '0'..'9' }) return null
      part.toInt().takeIf { it <= 255 }?.toByte() ?: return null
    }
    val address = InetAddress.getByAddress(bytes.toByteArray()) as? Inet4Address
    return address?.takeIf(::isLocal)
  }

  fun isLocal(address: InetAddress) = address.isSiteLocalAddress || address.isLinkLocalAddress
}
