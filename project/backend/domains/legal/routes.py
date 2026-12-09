from flask import Response

PRIVACY_POLICY_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Privacy Policy</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #1f2937; }
    h1 { font-size: 1.9rem; margin-bottom: 0.25rem; }
    h2 { font-size: 1.2rem; margin-top: 1.75rem; }
    .meta { color: #6b7280; font-size: 0.9rem; margin-bottom: 2rem; }
    ul { padding-left: 1.25rem; }
  </style>
</head>
<body>
  <h1>Privacy Policy</h1>
  <p class="meta">Last updated: December 9, 2026</p>

  <p>Authenticator For PC is a browser extension for managing two-factor authentication (2FA) TOTP and HOTP codes with optional end-to-end encrypted cloud backup.</p>

  <h2>1. Data We Store and Process</h2>
  <ul>
    <li><strong>Encrypted Vault Backup:</strong> Your 2FA accounts (issuer name, optional email/label, and OTP secrets) are encrypted locally on your device using AES-256-GCM before being transmitted to our server. We never receive your decryption key or plaintext 2FA secrets.</li>
    <li><strong>Account Authentication:</strong> Your 24-digit account number is generated locally on your device. Only a derived authentication token is sent to our server and stored as a SHA-256 hash to identify your encrypted vault.</li>
    <li><strong>Local Browser Storage:</strong> Account entries and sync state are stored in <code>chrome.storage.local</code> on your device so your codes remain accessible across browser sessions.</li>
    <li><strong>QR Code Scanning:</strong> When you initiate a QR scan, the extension captures a temporary screenshot of the selected region on your active tab solely to decode the <code>otpauth://</code> URI locally. Screenshots are never uploaded or stored.</li>
    <li><strong>Abuse Prevention:</strong> Our server temporarily records IP addresses and request timestamps in a rolling window strictly to enforce rate limits and prevent abuse. Expired entries are automatically deleted.</li>
  </ul>

  <h2>2. Data Sharing and Selling</h2>
  <p>We do <strong>not</strong> sell, rent, or transfer user data to third parties, and we do not use user data for advertising, profiling, or creditworthiness.</p>

  <h2>3. Data Retention and Deletion</h2>
  <p>You can sign out at any time to clear all local extension data. Your encrypted cloud vault is retained only so you can restore your codes on another device using your 24-digit account number.</p>

  <h2>4. Security</h2>
  <p>All communication between the extension and our backend uses HTTPS. Vault backups are encrypted client-side with AES-256-GCM and PBKDF2-SHA256 key derivation.</p>

  <h2>5. Contact</h2>
  <p>If you have questions about this privacy policy, please open an issue on our GitHub repository: <a href="https://github.com/christos-evlidis/PC-Authenticator">github.com/christos-evlidis/PC-Authenticator</a>.</p>
</body>
</html>
"""


def register_legal(app):
    @app.route("/privacy", methods=["GET"])
    def privacy_policy():
        return Response(PRIVACY_POLICY_HTML, status=200, mimetype="text/html")
