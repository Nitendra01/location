package com.wedding.locator

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.drawable.Icon
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class LocationShareService : Service() {

    companion object {
        const val ACTION_START = "com.wedding.locator.ACTION_START"
        const val ACTION_STOP = "com.wedding.locator.ACTION_STOP"

        const val EIGHT_HOURS_MS = 8L * 60L * 60L * 1000L
        private const val SEND_EVERY_MS = 10_000L
        private const val HEARTBEAT_MS = 30_000L
        private const val TICK_MS = 15_000L
        private const val MIN_MOVE_METERS = 20f

        private const val CHANNEL_ID = "wedding_8h_location"
        private const val NOTIF_ID = 1001
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val ioExecutor = Executors.newSingleThreadExecutor()

    private var locationManager: LocationManager? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var isRunning = false

    private var latestLocation: Location? = null
    private var lastSentLocation: Location? = null
    private var lastSentAt: Long = 0L

    private val locationListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            handleNewLocation(location, force = false)
        }

        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
    }

    private val tickRunnable = object : Runnable {
        override fun run() {
            if (!isRunning) return
            val until = SharePrefs.getShareUntil(this@LocationShareService)
            val now = System.currentTimeMillis()
            if (until <= now) {
                SharePrefs.setStatus(this@LocationShareService, "Completed 8-hour sharing session")
                stopSharing(notifyServer = true)
                return
            }

            // Heartbeat every 30s so the admin dashboard shows "Live" even while stationary.
            val loc = latestLocation
            if (loc != null && now - lastSentAt >= HEARTBEAT_MS) {
                sendLocationAsync(loc, until)
            }

            updateNotification(until)
            mainHandler.postDelayed(this, TICK_MS)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                SharePrefs.setStatus(this, "Sharing stopped")
                stopSharing(notifyServer = true)
                return START_NOT_STICKY
            }
            else -> startSharing()
        }
        return START_STICKY
    }

    private fun hasLocationPermission(): Boolean {
        val fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private fun startSharing() {
        if (!hasLocationPermission()) {
            SharePrefs.setShareUntil(this, 0L)
            SharePrefs.setStatus(this, "Location permission required")
            stopSelf()
            return
        }

        val name = SharePrefs.getGuestName(this)
        val server = SharePrefs.getServerUrl(this)
        if (name.isBlank() || server.isBlank()) {
            SharePrefs.setShareUntil(this, 0L)
            SharePrefs.setStatus(this, "Missing name or wedding site URL")
            stopSelf()
            return
        }

        ensureNotificationChannel()

        val now = System.currentTimeMillis()
        var until = SharePrefs.getShareUntil(this)
        if (until <= now) {
            until = now + EIGHT_HOURS_MS
            SharePrefs.setShareUntil(this, until)
        }

        val notif = buildNotification(until)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NOTIF_ID, notif)
        }

        if (!isRunning) {
            isRunning = true
            acquireWakeLock((until - now).coerceAtLeast(60_000L))
            registerLocationProviders()
            SharePrefs.setStatus(this, "Waiting for GPS fix…")
            mainHandler.removeCallbacks(tickRunnable)
            mainHandler.postDelayed(tickRunnable, TICK_MS)
        } else {
            updateNotification(until)
        }
    }

    private fun acquireWakeLock(timeoutMs: Long) {
        try {
            releaseWakeLock()
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            val wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "WeddingLocator::Share8hLock")
            wl.setReferenceCounted(false)
            wl.acquire(timeoutMs)
            wakeLock = wl
        } catch (_: Exception) {
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.let { if (it.isHeld) it.release() }
        } catch (_: Exception) {
        }
        wakeLock = null
    }

    private fun registerLocationProviders() {
        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        locationManager = lm

        try {
            lm.removeUpdates(locationListener)
        } catch (_: SecurityException) {
        }

        val candidates = mutableListOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            candidates.add("fused")
        }

        var bestInitial: Location? = null
        for (provider in candidates) {
            try {
                if (lm.allProviders.contains(provider)) {
                    lm.requestLocationUpdates(provider, 5_000L, 5f, locationListener, Looper.getMainLooper())
                    val last = lm.getLastKnownLocation(provider)
                    if (last != null) {
                        if (bestInitial == null || last.time > bestInitial.time) {
                            bestInitial = last
                        }
                    }
                }
            } catch (_: Exception) {
            }
        }

        // Send an immediate initial check-in if a recent cached location exists (< 10 min old).
        if (bestInitial != null && System.currentTimeMillis() - bestInitial.time < 10 * 60_000L) {
            handleNewLocation(bestInitial, force = true)
        }
    }

    private fun handleNewLocation(loc: Location, force: Boolean) {
        latestLocation = loc

        val vLat = SharePrefs.getVenueLat(this)
        val vLng = SharePrefs.getVenueLng(this)
        if (vLat != null && vLng != null) {
            val d = SharePrefs.distanceKm(loc.latitude, loc.longitude, vLat, vLng)
            SharePrefs.saveSyncState(this, d, SharePrefs.getLastSyncMs(this), SharePrefs.getLastStatus(this))
        }

        val until = SharePrefs.getShareUntil(this)
        val now = System.currentTimeMillis()
        if (until <= now) {
            stopSharing(notifyServer = true)
            return
        }

        val prev = lastSentLocation
        val movedEnough = prev == null || prev.distanceTo(loc) >= MIN_MOVE_METERS
        val waitedEnough = now - lastSentAt >= SEND_EVERY_MS
        if (force || (waitedEnough && movedEnough) || now - lastSentAt >= HEARTBEAT_MS) {
            sendLocationAsync(loc, until)
        }
    }

    private fun sendLocationAsync(loc: Location, until: Long) {
        val name = SharePrefs.getGuestName(this)
        val server = SharePrefs.getServerUrl(this)
        if (name.isBlank() || server.isBlank()) return

        lastSentAt = System.currentTimeMillis()
        lastSentLocation = loc

        ioExecutor.execute {
            var conn: HttpURLConnection? = null
            try {
                val url = URL("$server/api/location")
                conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 12_000
                    readTimeout = 12_000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }

                val payload = JSONObject().apply {
                    put("name", name)
                    put("lat", loc.latitude)
                    put("lng", loc.longitude)
                    if (loc.hasAccuracy()) put("accuracy", loc.accuracy.toDouble())
                    put("source", "android")
                    put("shareUntil", until)
                }

                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(payload.toString())
                    writer.flush()
                }

                val code = conn.responseCode
                if (code in 200..299) {
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    val json = JSONObject(body)
                    val dist = if (json.has("distanceKm")) json.optDouble("distanceKm") else Double.NaN
                    if (json.has("venue")) {
                        val v = json.getJSONObject("venue")
                        SharePrefs.saveVenue(
                            this,
                            v.optString("name", "Wedding Venue"),
                            v.optString("address", ""),
                            v.optDouble("lat", 0.0),
                            v.optDouble("lng", 0.0)
                        )
                    }
                    SharePrefs.saveSyncState(
                        this,
                        if (dist.isNaN()) null else dist,
                        System.currentTimeMillis(),
                        "Live · synced with hosts"
                    )
                    mainHandler.post { if (isRunning) updateNotification(until) }
                } else {
                    SharePrefs.setStatus(this, "Server error ($code) — will retry")
                }
            } catch (_: Exception) {
                SharePrefs.setStatus(this, "Offline — will retry automatically")
            } finally {
                conn?.disconnect()
            }
        }
    }

    private fun stopSharing(notifyServer: Boolean) {
        isRunning = false
        mainHandler.removeCallbacks(tickRunnable)
        try {
            locationManager?.removeUpdates(locationListener)
        } catch (_: Exception) {
        }

        val name = SharePrefs.getGuestName(this)
        val server = SharePrefs.getServerUrl(this)
        SharePrefs.setShareUntil(this, 0L)

        if (notifyServer && name.isNotBlank() && server.isNotBlank()) {
            ioExecutor.execute {
                var conn: HttpURLConnection? = null
                try {
                    val url = URL("$server/api/location")
                    conn = (url.openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 8_000
                        readTimeout = 8_000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    }
                    val payload = JSONObject().apply {
                        put("name", name)
                        put("stopped", true)
                    }
                    OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use {
                        it.write(payload.toString())
                        it.flush()
                    }
                    conn.responseCode
                } catch (_: Exception) {
                } finally {
                    conn?.disconnect()
                }
            }
        }

        releaseWakeLock()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun ensureNotificationChannel() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "8-Hour Live Location Sharing",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Shows remaining time while sharing your arrival with wedding hosts"
            setShowBadge(false)
        }
        nm.createNotificationChannel(channel)
    }

    private fun buildNotification(untilMs: Long): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
        val openPi = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, LocationShareService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPi = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val name = SharePrefs.getGuestName(this)
        val distText = SharePrefs.getLastDistanceKm(this)?.let { SharePrefs.formatDistance(it) }
        val remText = SharePrefs.formatRemaining(untilMs, includeSeconds = false)
        val subtitle = if (distText != null) "$distText · $remText" else "Sharing as $name · $remText"

        val stopIcon = Icon.createWithResource(this, R.drawable.ic_notif)
        val stopAction = Notification.Action.Builder(stopIcon, "Stop Sharing", stopPi).build()

        return Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notif)
            .setContentTitle("Sharing live location (${SharePrefs.getVenueName(this)})")
            .setContentText(subtitle)
            .setContentIntent(openPi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(stopAction)
            .build()
    }

    private fun updateNotification(untilMs: Long) {
        if (!isRunning) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIF_ID, buildNotification(untilMs))
    }

    override fun onDestroy() {
        isRunning = false
        mainHandler.removeCallbacks(tickRunnable)
        try {
            locationManager?.removeUpdates(locationListener)
        } catch (_: Exception) {
        }
        releaseWakeLock()
        ioExecutor.shutdown()
        super.onDestroy()
    }
}
