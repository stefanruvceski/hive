package com.ruvceski.hive.localprinter

import java.io.EOFException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/** The answer is not one Hive reads: not HTTP, not a 200, or larger than any printer's answer. */
class BadAnswerException(message: String) : IOException(message)

/**
 * One HTTP POST over an open connection. Written by hand because every HTTP client on Android
 * follows the app's network rules, which refuse plain http (docs/decisions/0008). No Android classes
 * here, so it can be tried on any JVM.
 */
internal object HttpPost {
  private const val MAX_ANSWER = 1024 * 1024
  private const val MAX_LINE = 8 * 1024
  private const val MAX_HEADERS = 100

  fun send(output: OutputStream, host: String, path: String, contentType: String, body: ByteArray) {
    val head = "POST $path HTTP/1.1\r\n" +
      "Host: $host\r\n" +
      "Content-Type: $contentType\r\n" +
      "Content-Length: ${body.size}\r\n" +
      "Connection: close\r\n\r\n"
    output.write(head.toByteArray(Charsets.US_ASCII))
    output.write(body)
    output.flush()
  }

  fun readAnswer(input: InputStream): ByteArray {
    var status: Int
    var headers: Map<String, String>
    do {
      status = readStatus(input)
      headers = readHeaders(input)
    } while (status in 100..199) // "100 Continue": the real answer follows.
    if (status != 200) throw BadAnswerException("The printer answered HTTP $status")
    if (headers["transfer-encoding"]?.lowercase()?.contains("chunked") == true) {
      return readChunks(input)
    }
    val length = headers["content-length"] ?: return readToEnd(input)
    return readExactly(input, sized(length.toIntOrNull()))
  }

  /** Only how it ended: for a device whose answer has nothing else to say. */
  fun readResult(input: InputStream): Int {
    var status: Int
    do {
      status = readStatus(input)
      readHeaders(input)
    } while (status in 100..199)
    return status
  }

  private fun readStatus(input: InputStream): Int {
    val parts = readLine(input).split(" ")
    if (!parts[0].startsWith("HTTP/1.")) throw BadAnswerException("This is not an HTTP answer")
    return parts.getOrNull(1)?.toIntOrNull() ?: throw BadAnswerException("No HTTP status")
  }

  private fun readHeaders(input: InputStream): Map<String, String> {
    val headers = mutableMapOf<String, String>()
    repeat(MAX_HEADERS) {
      val line = readLine(input)
      if (line.isEmpty()) return headers
      headers[line.substringBefore(':').trim().lowercase()] = line.substringAfter(':', "").trim()
    }
    throw BadAnswerException("Too many headers")
  }

  private fun readChunks(input: InputStream): ByteArray {
    var all = ByteArray(0)
    while (true) {
      val size = sized(readLine(input).substringBefore(';').trim().toIntOrNull(16))
      if (size == 0) return all
      sized(all.size + size)
      all += readExactly(input, size)
      readLine(input)
    }
  }

  private fun readToEnd(input: InputStream): ByteArray {
    var all = ByteArray(0)
    val buffer = ByteArray(8 * 1024)
    while (true) {
      val count = input.read(buffer)
      if (count < 0) return all
      sized(all.size + count)
      all += buffer.copyOf(count)
    }
  }

  private fun sized(length: Int?): Int {
    if (length == null || length !in 0..MAX_ANSWER) throw BadAnswerException("Wrong answer size")
    return length
  }

  private fun readExactly(input: InputStream, length: Int): ByteArray {
    val bytes = ByteArray(length)
    var at = 0
    while (at < length) {
      val count = input.read(bytes, at, length - at)
      if (count < 0) throw EOFException("The answer ends too early")
      at += count
    }
    return bytes
  }

  private fun readLine(input: InputStream): String {
    val line = StringBuilder()
    while (true) {
      val next = input.read()
      if (next < 0) throw EOFException("The answer ends too early")
      if (next == '\n'.code) return line.toString().removeSuffix("\r")
      if (line.length >= MAX_LINE) throw BadAnswerException("A line is too long")
      line.append(next.toChar())
    }
  }
}
