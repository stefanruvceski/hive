package com.ruvceski.hive.localprinter

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket

class SearchFailedException(code: Int) :
  CodedException("ERR_PRINTER_SEARCH", "The search could not start ($code)", null)

class NotLocalException :
  CodedException("ERR_PRINTER_ADDRESS", "This is not an address on the local network", null)

/** Nothing was sent: safe to try again. */
class UnreachableException(cause: Throwable) :
  CodedException("ERR_PRINTER_UNREACHABLE", "The printer does not answer", cause)

/** The request went out, in part or whole, and no usable answer came back. */
class NoAnswerException(cause: Throwable) :
  CodedException("ERR_PRINTER_NO_ANSWER", "The connection to the printer was lost", cause)

/**
 * Printers on the local network: finds them and passes one request on. The bytes are the caller's;
 * see src/lib/local-printer.ts and docs/decisions/0008.
 */
class LocalPrinterModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LocalPrinter")

    AsyncFunction("find") Coroutine { timeoutMs: Int ->
      PrinterSearch(context).find(timeoutMs.toLong()).map {
        mapOf("name" to it.name, "host" to it.host, "port" to it.port)
      }
    }

    AsyncFunction("post") Coroutine { host: String, port: Int, body: ByteArray, timeoutMs: Int ->
      withContext(Dispatchers.IO) { post(host, port, body, timeoutMs) }
    }
  }

  private fun post(host: String, port: Int, body: ByteArray, timeoutMs: Int): ByteArray {
    val address = LanAddress.parse(host) ?: throw NotLocalException()
    if (port !in 1..65535) throw NotLocalException()
    openSocket().use { socket ->
      try {
        socket.connect(InetSocketAddress(address, port), CONNECT_TIMEOUT_MS)
        socket.soTimeout = timeoutMs
      } catch (error: IOException) {
        throw UnreachableException(error)
      }
      try {
        HttpPost.send(socket.getOutputStream(), "$host:$port", PATH, CONTENT_TYPE, body)
        return HttpPost.readAnswer(socket.getInputStream())
      } catch (error: IOException) {
        throw NoAnswerException(error)
      }
    }
  }

  /**
   * On the Wi-Fi, also when it has no internet (the printer's own network) and Android would send
   * everything else through mobile data.
   */
  private fun openSocket(): Socket {
    val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    @Suppress("DEPRECATION")
    val wifi = manager.allNetworks.firstOrNull {
      manager.getNetworkCapabilities(it)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    }
    return try {
      wifi?.socketFactory?.createSocket() ?: Socket()
    } catch (error: IOException) {
      throw UnreachableException(error)
    }
  }

  private companion object {
    const val PATH = "/ipp/print"
    const val CONTENT_TYPE = "application/ipp"
    const val CONNECT_TIMEOUT_MS = 6_000
  }
}
