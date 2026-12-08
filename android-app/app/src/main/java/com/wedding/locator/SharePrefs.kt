package com.wedding.locator

import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

data class ParsedLink(val serverUrl: String, val guestName: String?)

object SharePrefs {
    private const val PREFS_NAME = "wedding_locator_prefs"

    private fun prefs(ctx: Context): SharedPreferences =
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getGuestName(ctx: Context): String =
        prefs(ctx).getString("guest_name", "") ?: ""

    fun setGuestName(ctx: Context, value: String) {
        prefs(ctx).edit().putString("guest_name", value.trim()).apply()
    }

    fun getServerUrl(ctx: Context): String =
        prefs(ctx).getString("server_url", "") ?: ""

    fun setServerUrl(ctx: Context, value: String) {
        prefs(ctx).edit().putString("server_url", normalizeServerUrl(value)).apply()
    }

    fun getShareUntil(ctx: Context): Long =
        prefs(ctx).getLong("share_until", 0L)

    fun setShareUntil(ctx: Context, untilMs: Long) {
        prefs(ctx).edit().putLong("share_until", untilMs).apply()
    }

    fun isSharingActive(ctx: Context): Boolean {
        val until = getShareUntil(ctx)
        return until > System.currentTimeMillis()
    }

    fun saveVenue(ctx: Context, name: String, address: String, lat: Double, lng: Double) {
        prefs(ctx).edit()
            .putString("venue_name", name)
            .putString("venue_address", address)
            .putString("venue_lat", lat.toString())
            .putString("venue_lng", lng.toString())
            .apply()
    }

    fun getVenueName(ctx: Context): String =
        prefs(ctx).getString("venue_name", "Wedding Venue") ?: "Wedding Venue"

    fun getVenueAddress(ctx: Context): String =
        prefs(ctx).getString("venue_address", "") ?: ""

    fun getVenueLat(ctx: Context): Double? =
        prefs(ctx).getString("venue_lat", null)?.toDoubleOrNull()

    fun getVenueLng(ctx: Context): Double? =
        prefs(ctx).getString("venue_lng", null)?.toDoubleOrNull()

    fun saveSyncState(ctx: Context, distanceKm: Double?, syncTimeMs: Long, status: String) {
        val ed = prefs(ctx).edit()
            .putLong("last_sync_ms", syncTimeMs)
            .putString("last_status", status)
        if (distanceKm != null && !distanceKm.isNaN()) {
            ed.putString("last_distance_km", distanceKm.toString())
        }
        ed.apply()
    }

    fun setStatus(ctx: Context, status: String) {
        prefs(ctx).edit().putString("last_status", status).apply()
    }

    fun getLastStatus(ctx: Context): String =
        prefs(ctx).getString("last_status", "") ?: ""

    fun getLastSyncMs(ctx: Context): Long =
        prefs(ctx).getLong("last_sync_ms", 0L)

    fun getLastDistanceKm(ctx: Context): Double? =
        prefs(ctx).getString("last_distance_km", null)?.toDoubleOrNull()

    fun normalizeServerUrl(raw: String): String {
        var s = raw.trim()
        if (s.isEmpty()) return ""
        if (!s.startsWith("http://") && !s.startsWith("https://")) {
            val isLocal = s.startsWith("localhost") || s.startsWith("127.") || s.startsWith("192.168.") || s.startsWith("10.")
            s = (if (isLocal) "http://" else "https://") + s
        }
        return try {
            val u = Uri.parse(s)
            val scheme = u.scheme ?: "https"
            val authority = u.encodedAuthority ?: return s.trimEnd('/')
            "$scheme://$authority"
        } catch (_: Exception) {
            s.trimEnd('/')
        }
    }

    // Parses either a full QR URL ("https://site.vercel.app/?name=Priya") or deep link ("weddinglocator://share?server=...&name=...").
    fun parseLink(raw: String): ParsedLink? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        return try {
            val uri = Uri.parse(trimmed)
            if (uri.scheme == "weddinglocator") {
                val server = normalizeServerUrl(uri.getQueryParameter("server") ?: "")
                val name = uri.getQueryParameter("name")?.trim()?.takeIf { it.isNotEmpty() }
                if (server.isEmpty() && name == null) null else ParsedLink(server, name)
            } else if (uri.scheme == "http" || uri.scheme == "https") {
                val server = normalizeServerUrl(trimmed)
                val name = uri.getQueryParameter("name")?.trim()?.takeIf { it.isNotEmpty() }
                if (server.isEmpty()) null else ParsedLink(server, name)
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun distanceKm(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
        val r = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLng = Math.toRadians(lng2 - lng1)
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLng / 2) * sin(dLng / 2)
        return 2 * r * asin(sqrt(a))
    }

    fun formatDistance(km: Double?): String {
        if (km == null || km.isNaN()) return "Calculating…"
        if (km <= 0.15) return "At the venue! 🎉"
        if (km < 1.0) return "${(km * 1000.0).roundToInt()} m away"
        if (km < 10.0) return String.format("%.2f km away", km)
        return String.format("%.1f km away", km)
    }

    fun formatRemaining(untilMs: Long, includeSeconds: Boolean = false): String {
        val diff = untilMs - System.currentTimeMillis()
        if (diff <= 0L) return "Ended"
        val totalSec = diff / 1000L
        val h = totalSec / 3600L
        val m = (totalSec % 3600L) / 60L
        val s = totalSec % 60L
        return if (includeSeconds) {
            String.format("%dh %02dm %02ds", h, m, s)
        } else if (h > 0) {
            "${h}h ${m}m left"
        } else {
            "${m}m left"
        }
    }
}
