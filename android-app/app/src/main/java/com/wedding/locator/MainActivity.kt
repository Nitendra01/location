package com.wedding.locator

import android.Manifest
import android.app.Activity
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MainActivity : Activity() {

    companion object {
        private const val REQ_PERMISSIONS = 2001

        private val COLOR_BG = Color.parseColor("#FBF6F1")
        private val COLOR_CARD = Color.parseColor("#FFFFFF")
        private val COLOR_INK = Color.parseColor("#3A2A2D")
        private val COLOR_MUTED = Color.parseColor("#8A7A7C")
        private val COLOR_ACCENT = Color.parseColor("#7A3E48")
        private val COLOR_GOLD = Color.parseColor("#C9A46A")
        private val COLOR_OK = Color.parseColor("#2F7D4F")
        private val COLOR_OK_BG = Color.parseColor("#E3F3E8")
        private val COLOR_WARN = Color.parseColor("#B5532F")
        private val COLOR_LINE = Color.parseColor("#EADFD6")
    }

    private val uiHandler = Handler(Looper.getMainLooper())
    private val netExecutor = Executors.newSingleThreadExecutor()

    private lateinit var venueTitleView: TextView
    private lateinit var venueAddressView: TextView
    private lateinit var statusPillView: TextView
    private lateinit var distanceBigView: TextView
    private lateinit var countdownView: TextView
    private lateinit var syncDetailView: TextView

    private lateinit var nameInput: EditText
    private lateinit var serverInput: EditText
    private lateinit var pasteLinkBtn: Button
    private lateinit var primaryActionBtn: Button
    private lateinit var stopBtn: Button
    private lateinit var directionsBtn: Button

    private var pendingAutoStart = false

    private val uiRefreshRunnable = object : Runnable {
        override fun run() {
            refreshUiState()
            uiHandler.postDelayed(this, 1000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = COLOR_ACCENT
        buildUi()

        nameInput.setText(SharePrefs.getGuestName(this))
        serverInput.setText(SharePrefs.getServerUrl(this))

        handleIncomingIntent(intent)
        fetchVenueIfPossible()
        refreshUiState()
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
        fetchVenueIfPossible()
        refreshUiState()
    }

    override fun onResume() {
        super.onResume()
        uiHandler.removeCallbacks(uiRefreshRunnable)
        uiHandler.post(uiRefreshRunnable)
    }

    override fun onPause() {
        uiHandler.removeCallbacks(uiRefreshRunnable)
        super.onPause()
    }

    override fun onDestroy() {
        netExecutor.shutdown()
        super.onDestroy()
    }

    private fun handleIncomingIntent(incoming: Intent?) {
        val data = incoming?.data ?: return
        val parsed = SharePrefs.parseLink(data.toString()) ?: return
        if (parsed.serverUrl.isNotEmpty()) {
            SharePrefs.setServerUrl(this, parsed.serverUrl)
            serverInput.setText(parsed.serverUrl)
        }
        if (!parsed.guestName.isNullOrBlank()) {
            SharePrefs.setGuestName(this, parsed.guestName)
            nameInput.setText(parsed.guestName)
        }
        if (data.getQueryParameter("autostart") == "1") {
            onStartSharingClicked()
        }
    }

    private fun buildUi() {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(COLOR_BG)
            isFillViewport = true
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(28), dp(20), dp(36))
        }

        // Header
        val ornament = TextView(this).apply {
            text = "✦   ✦   ✦"
            setTextColor(COLOR_GOLD)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            gravity = Gravity.CENTER
        }
        val title = TextView(this).apply {
            text = "Wedding Guest Locator"
            typeface = Typeface.SERIF
            setTextColor(COLOR_ACCENT)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            gravity = Gravity.CENTER
            setPadding(0, dp(4), 0, dp(4))
        }
        val subtitle = TextView(this).apply {
            text = "8-hour background location sharing with your hosts"
            setTextColor(COLOR_MUTED)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(18))
        }
        root.addView(ornament)
        root.addView(title)
        root.addView(subtitle)

        // Status & Venue Card
        val statusCard = createCard().apply {
            gravity = Gravity.CENTER_HORIZONTAL
        }

        statusPillView = TextView(this).apply {
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            setPadding(dp(12), dp(5), dp(12), dp(5))
            typeface = Typeface.DEFAULT_BOLD
        }
        statusCard.addView(
            statusPillView,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        )

        venueTitleView = TextView(this).apply {
            typeface = Typeface.SERIF
            setTextColor(COLOR_INK)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
            gravity = Gravity.CENTER
            setPadding(0, dp(10), 0, dp(2))
        }
        venueAddressView = TextView(this).apply {
            setTextColor(COLOR_MUTED)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            gravity = Gravity.CENTER
        }
        distanceBigView = TextView(this).apply {
            typeface = Typeface.SERIF
            setTextColor(COLOR_ACCENT)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 34f)
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, dp(4))
        }
        countdownView = TextView(this).apply {
            setTextColor(COLOR_OK)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
        }
        syncDetailView = TextView(this).apply {
            setTextColor(COLOR_MUTED)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            gravity = Gravity.CENTER
            setPadding(0, dp(4), 0, dp(12))
        }

        directionsBtn = createButton("🧭 Open Venue in Google Maps", filled = false).apply {
            setOnClickListener { openDirections() }
        }

        statusCard.addView(venueTitleView)
        statusCard.addView(venueAddressView)
        statusCard.addView(distanceBigView)
        statusCard.addView(countdownView)
        statusCard.addView(syncDetailView)
        statusCard.addView(directionsBtn)
        root.addView(statusCard, cardMargin())

        // Setup & Action Card
        val formCard = createCard()

        val formTitle = TextView(this).apply {
            text = "Guest Details"
            typeface = Typeface.SERIF
            setTextColor(COLOR_ACCENT)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
            setPadding(0, 0, 0, dp(8))
        }
        formCard.addView(formTitle)

        formCard.addView(createLabel("Your Name"))
        nameInput = createInput("e.g. Priya Sharma", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS)
        installSmartLinkWatcher(nameInput)
        formCard.addView(nameInput)

        val urlSpacer = View(this)
        formCard.addView(urlSpacer, LinearLayout.LayoutParams(1, dp(10)))

        formCard.addView(createLabel("Wedding Website URL (or paste full QR link)"))
        serverInput = createInput("https://your-wedding.vercel.app", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        installSmartLinkWatcher(serverInput)
        formCard.addView(serverInput)

        pasteLinkBtn = createButton("📋 Paste QR Link from Clipboard", filled = false).apply {
            setOnClickListener { pasteFromClipboard() }
        }
        formCard.addView(pasteLinkBtn, topMargin(dp(10)))

        primaryActionBtn = createButton("🚀 Share Live Location for 8 Hours", filled = true).apply {
            setOnClickListener { onStartSharingClicked() }
        }
        formCard.addView(primaryActionBtn, topMargin(dp(14)))

        stopBtn = createButton("✕ Stop Sharing Now", filled = false, textColor = COLOR_WARN, strokeColor = COLOR_WARN).apply {
            setOnClickListener { onStopSharingClicked() }
        }
        formCard.addView(stopBtn, topMargin(dp(10)))

        val consentNote = TextView(this).apply {
            text = "Your location is shared only with the wedding hosts for 8 hours (even when your screen is off) and stops automatically. You can stop anytime here or from the Android notification."
            setTextColor(COLOR_MUTED)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            setPadding(0, dp(12), 0, 0)
        }
        formCard.addView(consentNote)

        root.addView(formCard, cardMargin())
        scroll.addView(root)
        setContentView(scroll)
    }

    // If a user pastes a full QR URL ("https://.../?name=Priya") into either input, auto-fill both!
    private fun installSmartLinkWatcher(editText: EditText) {
        editText.addTextChangedListener(object : TextWatcher {
            private var handling = false
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                if (handling) return
                val text = s?.toString()?.trim() ?: return
                if ((text.startsWith("http://") || text.startsWith("https://") || text.startsWith("weddinglocator://")) && text.contains("name=")) {
                    val parsed = SharePrefs.parseLink(text) ?: return
                    handling = true
                    if (parsed.serverUrl.isNotEmpty()) serverInput.setText(parsed.serverUrl)
                    if (!parsed.guestName.isNullOrBlank()) nameInput.setText(parsed.guestName)
                    handling = false
                    fetchVenueIfPossible()
                }
            }
        })
    }

    private fun pasteFromClipboard() {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val raw = cm.primaryClip?.getItemAt(0)?.coerceToText(this)?.toString()?.trim() ?: ""
        val parsed = SharePrefs.parseLink(raw)
        if (parsed == null) {
            Toast.makeText(this, "Copy your wedding QR link first, then tap Paste", Toast.LENGTH_SHORT).show()
            return
        }
        if (parsed.serverUrl.isNotEmpty()) {
            serverInput.setText(parsed.serverUrl)
            SharePrefs.setServerUrl(this, parsed.serverUrl)
        }
        if (!parsed.guestName.isNullOrBlank()) {
            nameInput.setText(parsed.guestName)
            SharePrefs.setGuestName(this, parsed.guestName)
        }
        fetchVenueIfPossible()
        Toast.makeText(this, "Filled details from QR link!", Toast.LENGTH_SHORT).show()
    }

    private fun onStartSharingClicked() {
        val name = nameInput.text.toString().trim()
        val server = SharePrefs.normalizeServerUrl(serverInput.text.toString())

        if (name.isEmpty()) {
            Toast.makeText(this, "Please enter your name", Toast.LENGTH_SHORT).show()
            nameInput.requestFocus()
            return
        }
        if (server.isEmpty()) {
            Toast.makeText(this, "Please enter the wedding website URL", Toast.LENGTH_SHORT).show()
            serverInput.requestFocus()
            return
        }

        SharePrefs.setGuestName(this, name)
        SharePrefs.setServerUrl(this, server)
        serverInput.setText(server)
        fetchVenueIfPossible()

        if (!hasLocationPermission()) {
            pendingAutoStart = true
            val perms = mutableListOf(
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                perms.add(Manifest.permission.POST_NOTIFICATIONS)
            }
            requestPermissions(perms.toTypedArray(), REQ_PERMISSIONS)
            return
        }

        launchEightHourService()
    }

    private fun hasLocationPermission(): Boolean {
        val fine = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_PERMISSIONS) {
            val shouldStart = pendingAutoStart
            pendingAutoStart = false
            if (hasLocationPermission() && shouldStart) {
                launchEightHourService()
            } else if (!hasLocationPermission()) {
                Toast.makeText(this, "Location permission is needed to share your distance", Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun launchEightHourService() {
        val until = System.currentTimeMillis() + LocationShareService.EIGHT_HOURS_MS
        SharePrefs.setShareUntil(this, until)
        SharePrefs.setStatus(this, "Starting 8-hour live sharing…")

        val svc = Intent(this, LocationShareService::class.java).apply {
            action = LocationShareService.ACTION_START
        }
        startForegroundService(svc)
        refreshUiState()
        Toast.makeText(this, "Sharing live location for 8 hours", Toast.LENGTH_SHORT).show()
    }

    private fun onStopSharingClicked() {
        val svc = Intent(this, LocationShareService::class.java).apply {
            action = LocationShareService.ACTION_STOP
        }
        startService(svc)
        SharePrefs.setShareUntil(this, 0L)
        SharePrefs.setStatus(this, "Sharing stopped")
        refreshUiState()
    }

    private fun fetchVenueIfPossible() {
        val server = SharePrefs.normalizeServerUrl(serverInput.text.toString().ifBlank { SharePrefs.getServerUrl(this) })
        if (server.isBlank()) return
        netExecutor.execute {
            var conn: HttpURLConnection? = null
            try {
                conn = (URL("$server/api/venue").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8_000
                    readTimeout = 8_000
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                    val v = JSONObject(body).optJSONObject("venue")
                    if (v != null) {
                        SharePrefs.saveVenue(
                            this,
                            v.optString("name", "Wedding Venue"),
                            v.optString("address", ""),
                            v.optDouble("lat", 0.0),
                            v.optDouble("lng", 0.0)
                        )
                        uiHandler.post { refreshUiState() }
                    }
                }
            } catch (_: Exception) {
            } finally {
                conn?.disconnect()
            }
        }
    }

    private fun openDirections() {
        val lat = SharePrefs.getVenueLat(this)
        val lng = SharePrefs.getVenueLng(this)
        if (lat == null || lng == null) {
            Toast.makeText(this, "Connect to the wedding site first to load venue coordinates", Toast.LENGTH_SHORT).show()
            return
        }
        val uri = Uri.parse("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng")
        startActivity(Intent(Intent.ACTION_VIEW, uri))
    }

    private fun refreshUiState() {
        val active = SharePrefs.isSharingActive(this)
        val until = SharePrefs.getShareUntil(this)

        venueTitleView.text = SharePrefs.getVenueName(this)
        val addr = SharePrefs.getVenueAddress(this)
        venueAddressView.text = addr
        venueAddressView.visibility = if (addr.isBlank()) View.GONE else View.VISIBLE

        val pillBg = GradientDrawable().apply {
            cornerRadius = dp(999).toFloat()
            setColor(if (active) COLOR_OK_BG else Color.parseColor("#F3ECE6"))
        }
        statusPillView.background = pillBg
        statusPillView.setTextColor(if (active) COLOR_OK else COLOR_MUTED)
        statusPillView.text = if (active) "● SHARING LIVE (8H)" else "● NOT SHARING"

        val dist = SharePrefs.getLastDistanceKm(this)
        if (active || dist != null) {
            distanceBigView.visibility = View.VISIBLE
            distanceBigView.text = SharePrefs.formatDistance(dist)
        } else {
            distanceBigView.visibility = View.GONE
        }

        if (active) {
            countdownView.visibility = View.VISIBLE
            countdownView.text = "Auto-stops in ${SharePrefs.formatRemaining(until, includeSeconds = true)}"
        } else {
            countdownView.visibility = View.GONE
        }

        val status = SharePrefs.getLastStatus(this)
        syncDetailView.text = if (status.isNotBlank()) status else "Tap below to share your arrival for 8 hours"

        directionsBtn.visibility = if (SharePrefs.getVenueLat(this) != null) View.VISIBLE else View.GONE

        nameInput.isEnabled = !active
        serverInput.isEnabled = !active
        pasteLinkBtn.visibility = if (active) View.GONE else View.VISIBLE
        primaryActionBtn.text = if (active) "↻ Restart 8-Hour Timer" else "🚀 Share Live Location for 8 Hours"
        stopBtn.visibility = if (active) View.VISIBLE else View.GONE
    }

    // --- UI helpers ---

    private fun createCard(): LinearLayout {
        val bg = GradientDrawable().apply {
            setColor(COLOR_CARD)
            cornerRadius = dp(18).toFloat()
            setStroke(dp(1), COLOR_LINE)
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = bg
            setPadding(dp(20), dp(20), dp(20), dp(20))
        }
    }

    private fun createLabel(text: String): TextView = TextView(this).apply {
        this.text = text
        setTextColor(COLOR_MUTED)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        setPadding(0, 0, 0, dp(4))
    }

    private fun createInput(hintText: String, inputTypeFlags: Int): EditText {
        val bg = GradientDrawable().apply {
            setColor(Color.WHITE)
            cornerRadius = dp(12).toFloat()
            setStroke(dp(1), COLOR_LINE)
        }
        return EditText(this).apply {
            hint = hintText
            inputType = inputTypeFlags
            setTextColor(COLOR_INK)
            setHintTextColor(Color.parseColor("#B5A7A9"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            background = bg
            setPadding(dp(14), dp(12), dp(14), dp(12))
            isSingleLine = true
        }
    }

    private fun createButton(
        label: String,
        filled: Boolean,
        textColor: Int = if (filled) Color.WHITE else COLOR_ACCENT,
        strokeColor: Int = COLOR_ACCENT
    ): Button {
        val bg = GradientDrawable().apply {
            setColor(if (filled) COLOR_ACCENT else Color.TRANSPARENT)
            cornerRadius = dp(999).toFloat()
            setStroke(dp(1), strokeColor)
        }
        return Button(this).apply {
            text = label
            isAllCaps = false
            setTextColor(textColor)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            background = bg
            stateListAnimator = null
            setPadding(dp(18), dp(12), dp(18), dp(12))
        }
    }

    private fun cardMargin(): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            bottomMargin = dp(16)
        }

    private fun topMargin(px: Int): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            topMargin = px
        }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()
}
