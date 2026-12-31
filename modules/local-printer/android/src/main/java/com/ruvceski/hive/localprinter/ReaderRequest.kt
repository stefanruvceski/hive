package com.ruvceski.hive.localprinter

import java.io.EOFException
import java.io.InputStream
import java.io.OutputStream

/**
 * What a BOOX reader understands while its Transfer screen is open (docs/decisions/0015): "are you
 * there" and "take this file". Written by hand for the same reason as [HttpPost], and without Android
 * classes too.
 */
internal object ReaderRequest {
  private const val CHUNK = 64 * 1024
  private const val BOUNDARY = "----HiveBooks7f3a1c5e9d"

  fun ping(output: OutputStream, host: String) {
    output.write("HEAD /ping HTTP/1.1\r\nHost: $host\r\nConnection: close\r\n\r\n".toByteArray(Charsets.US_ASCII))
    output.flush()
  }

  /** The file is read as it is sent, so its size costs no memory. */
  fun upload(
    output: OutputStream,
    host: String,
    fileType: Int,
    name: String,
    length: Long,
    file: InputStream,
    onSent: (Long) -> Unit
  ) {
    val quoted = name.replace("\"", "%22")
    val start = ("--$BOUNDARY\r\n" +
      "Content-Disposition: form-data; name=\"file\"; filename=\"$quoted\"\r\n" +
      "Content-Type: application/octet-stream\r\n\r\n").toByteArray(Charsets.UTF_8)
    val end = "\r\n--$BOUNDARY--\r\n".toByteArray(Charsets.US_ASCII)
    val head = "POST /upload?fileType=$fileType HTTP/1.1\r\n" +
      "Host: $host\r\n" +
      "Connection: close\r\n" +
      "Content-Type: multipart/form-data; boundary=$BOUNDARY\r\n" +
      "Content-Length: ${start.size + length + end.size}\r\n\r\n"
    output.write(head.toByteArray(Charsets.US_ASCII))
    output.write(start)
    val buffer = ByteArray(CHUNK)
    var sent = 0L
    while (sent < length) {
      val count = file.read(buffer, 0, minOf(CHUNK.toLong(), length - sent).toInt())
      if (count < 0) throw EOFException("The file is shorter than it was")
      output.write(buffer, 0, count)
      sent += count
      onSent(sent)
    }
    output.write(end)
    output.flush()
  }

  /** A name that is only a name: nothing that could end the header or lead to another folder. */
  fun isSafeName(name: String): Boolean =
    name.isNotBlank() && name.length <= MAX_NAME && name != "." && name != ".." &&
      name.none { it == '/' || it == '\\' || it.isISOControl() } &&
      Charsets.UTF_8.newEncoder().canEncode(name)

  private const val MAX_NAME = 200
}
