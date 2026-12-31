package com.ruvceski.hive.localprinter

import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap

class ReaderAddressException :
  CodedException("ERR_READER_ADDRESS", "This is not an address on the local network", null)

/** One announced itself, but its address did not come through. */
class ReaderHiddenException :
  CodedException("ERR_READER_HIDDEN", "A reader answers, but its address is not known", null)

/** Not a file of this app, or its name can't be sent. */
class ReaderFileException :
  CodedException("ERR_READER_FILE", "This file can't be sent", null)

/** Nothing was sent: safe to try again. */
class ReaderUnreachableException(cause: Throwable?) :
  CodedException("ERR_READER_UNREACHABLE", "The reader does not answer", cause)

/** The reader answered, and said no. */
class ReaderRefusedException(status: Int) :
  CodedException("ERR_READER_REFUSED", "The reader refused the file (HTTP $status)", null)

/** The file went out, in part or whole, and no answer came back. */
class ReaderNoAnswerException(cause: Throwable) :
  CodedException("ERR_READER_NO_ANSWER", "The connection to the reader was lost", cause)

class ReaderCanceledException :
  CodedException("ERR_READER_CANCELED", "The user stopped the transfer", null)

/**
 * A BOOX reader on the local network: finds it, and sends it one file of this app. In the printer's
 * library because both follow the same rules (docs/decisions/0008, 0015): private addresses only, a
 * socket of their own, no change to the app's network rules. See src/lib/local-reader.ts.
 */
class LocalReaderModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** The transfers going on, so one can be stopped at any point, also before its turn has come. */
  private val transfers = ConcurrentHashMap<String, Transfer>()

  override fun definition() = ModuleDefinition {
    Name("LocalReader")

    Events("onProgress")

    AsyncFunction("find") Coroutine { timeoutMs: Int ->
      val result = NetworkSearch(context, SERVICE_TYPE).find(timeoutMs.toLong(), SETTLE_MS)
      if (result.isHidden) throw ReaderHiddenException()
      result.devices.map {
        // Its own port is for something else: files go to port 80.
        mapOf("name" to it.name, "host" to it.host)
      }
    }

    AsyncFunction("upload") Coroutine { id: String, host: String, uri: String, name: String, fileType: Int ->
      withContext(Dispatchers.IO) { upload(id, host, uri, name, fileType) }
    }

    Function("cancel") { id: String ->
      transfers.getOrPut(id) { Transfer() }.cancel()
    }

    OnDestroy {
      transfers.values.forEach { it.cancel() }
    }
  }

  private fun ping(host: String, transfer: Transfer) {
    connect(host).use { socket ->
      transfer.start(socket)
      val status = try {
        socket.soTimeout = PING_TIMEOUT_MS
        ReaderRequest.ping(socket.getOutputStream(), host)
        HttpPost.readResult(socket.getInputStream())
      } catch (error: IOException) {
        if (transfer.canceled) throw ReaderCanceledException()
        throw ReaderUnreachableException(error)
      }
      if (status !in 200..299) throw ReaderUnreachableException(null)
    }
  }

  private fun upload(id: String, host: String, uri: String, name: String, fileType: Int) {
    val transfer = transfers.getOrPut(id) { Transfer() }
    try {
      val file = ownFile(uri)
      if (!ReaderRequest.isSafeName(name) || fileType !in 0..2) throw ReaderFileException()
      ping(host, transfer)
      connect(host).use { socket ->
        transfer.start(socket)
        try {
          socket.soTimeout = ANSWER_TIMEOUT_MS
          val length = file.length()
          val progress = Progress(length) { sendEvent("onProgress", mapOf("id" to id, "sent" to it)) }
          file.inputStream().use {
            ReaderRequest.upload(socket.getOutputStream(), host, fileType, name, length, it, progress::at)
          }
          val status = HttpPost.readResult(socket.getInputStream())
          if (status !in 200..299) throw ReaderRefusedException(status)
        } catch (error: IOException) {
          if (transfer.canceled) throw ReaderCanceledException()
          throw ReaderNoAnswerException(error)
        }
      }
    } finally {
      transfers.remove(id)
    }
  }

  private fun connect(host: String): Socket {
    val address = LanAddress.parse(host) ?: throw ReaderAddressException()
    val socket = try {
      wifiSocket(context)
    } catch (error: IOException) {
      throw ReaderUnreachableException(error)
    }
    try {
      socket.connect(InetSocketAddress(address, PORT), CONNECT_TIMEOUT_MS)
      return socket
    } catch (error: IOException) {
      runCatching { socket.close() }
      throw ReaderUnreachableException(error)
    }
  }

  /** Only what is in the app's own folders, whatever the path says. */
  private fun ownFile(uri: String): File {
    val path = Uri.parse(uri).takeIf { it.scheme == "file" }?.path ?: throw ReaderFileException()
    val file = File(path).canonicalFile
    val own = listOf(context.filesDir, context.cacheDir).any {
      file.path.startsWith(it.canonicalPath + File.separator)
    }
    if (!own || !file.isFile) throw ReaderFileException()
    return file
  }

  private class Transfer {
    private var socket: Socket? = null
    var canceled = false
      private set

    /** From here on [cancel] closes the socket, which ends the read or write it is waiting in. */
    @Synchronized
    fun start(socket: Socket) {
      if (canceled) throw ReaderCanceledException()
      this.socket = socket
    }

    @Synchronized
    fun cancel() {
      canceled = true
      runCatching { socket?.close() }
    }
  }

  /** At most a hundred reports: each one crosses into JavaScript. */
  private class Progress(private val length: Long, private val report: (Double) -> Unit) {
    private var last = -1L

    fun at(sent: Long) {
      val percent = if (length == 0L) 100 else sent * 100 / length
      if (percent == last) return
      last = percent
      report(percent / 100.0)
    }
  }

  private companion object {
    const val SERVICE_TYPE = "_nanoreader._tcp."
    const val PORT = 80
    const val SETTLE_MS = 1_200L
    const val CONNECT_TIMEOUT_MS = 5_000
    const val PING_TIMEOUT_MS = 5_000

    /** The reader stores the file before it answers, and it is slow. */
    const val ANSWER_TIMEOUT_MS = 180_000
  }
}
