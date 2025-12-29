# Reputly Display - Diagnostics & Logging System Testing Guide

This document describes how to test the production-safe diagnostics and logging system for ReputlyTV.

## Overview

The diagnostics system consists of:
- **Android TV App**: Structured logging with local storage and upload capability
- **Backend**: Log ingestion, storage, and retrieval endpoints
- **Admin UI**: Diagnostics panel for viewing device logs and health status

## Architecture

### Data Flow
1. Android app logs events locally to Room database (ring buffer, max 500 entries)
2. When triggered (by admin request or automatic sync), logs are uploaded to CMS
3. CMS stores logs in PostgreSQL with 14-day retention
4. Admin views logs and health status via diagnostics panel

### Log Levels
- **INFO**: Normal operational events (app start, playback, sync)
- **WARN**: Potential issues (offline mode, storage low, fallback shown)
- **ERROR**: Critical issues (decode errors, missing files, auth failures)

### Event Types
| Category | Events |
|----------|--------|
| App Lifecycle | APP_STARTED, APP_RESUMED, APP_PAUSED, APP_STOPPED, DEVICE_BOOT_DETECTED |
| Network | WIFI_CONNECTED, WIFI_DISCONNECTED, NETWORK_STATUS_CHANGED |
| Pairing | PAIRING_STARTED, PAIRING_SUCCESS, PAIRING_FAILED |
| Playback | PLAYBACK_STARTED, PLAYBACK_ITEM_RENDERED, PLAYBACK_ADVANCED, PLAYBACK_STALLED_DETECTED, PLAYBACK_RECOVERED, PLAYBACK_LOOP_COMPLETED |
| Playlist | PLAYLIST_REFRESH_STARTED, PLAYLIST_REFRESH_COMPLETED, PLAYLIST_UNCHANGED |
| Sync | SYNC_STARTED, SYNC_COMPLETED, SYNC_FAILED |
| Errors | OFFLINE_MODE_ACTIVE, MEDIA_FILE_MISSING, MEDIA_DECODE_ERROR, STORAGE_LOW, CACHE_CLEARED_DETECTED, FALLBACK_DEFAULT_ASSET_SHOWN |
| Auth | TOKEN_INVALID, AUTH_FAILED, DIAGNOSTICS_UPLOAD |

## Testing Procedures

### 1. Backend Log Ingestion (POST /api/screens/:token/logs)

Test the secure ingestion endpoint:

```bash
# Test log upload (use actual screen token)
curl -X POST http://localhost:5000/api/screens/YOUR_TOKEN/logs \
  -H "Content-Type: application/json" \
  -d '{
    "logs": [
      {
        "timestamp": "2025-01-01T12:00:00.000Z",
        "level": "INFO",
        "eventType": "APP_STARTED",
        "appVersion": "2.0.0",
        "deviceModel": "HK1 RBOX",
        "androidVersion": "11",
        "payload": "{\"boot_time\":1234}"
      }
    ]
  }'
```

**Expected:** `{ "success": true, "accepted": 1 }`

**Rate Limiting Test:**
```bash
# Second request within 60 seconds should be rate limited
curl -X POST http://localhost:5000/api/screens/YOUR_TOKEN/logs \
  -H "Content-Type: application/json" \
  -d '{"logs": []}'
```
**Expected:** `{ "error": "Rate limit exceeded" }` (429 status)

### 2. Admin Diagnostics Endpoint (GET /api/admin/screens/:id/diagnostics)

Requires admin session cookie:

```bash
curl -X GET http://localhost:5000/api/admin/screens/1/diagnostics \
  -H "Cookie: connect.sid=YOUR_SESSION"
```

**Expected Response:**
```json
{
  "screen": {
    "id": 1,
    "name": "Lobby Display",
    "token": "ABC123",
    "isActive": true,
    "isPaired": true,
    "deviceModel": "HK1 RBOX",
    "appVersion": "2.0.0",
    "androidVersion": "11",
    "lastHeartbeat": "2025-01-01T12:00:00.000Z",
    "lastPlaybackSnapshot": null
  },
  "recentErrors": [],
  "healthStatus": "HEALTHY"
}
```

### 3. Admin Logs Retrieval (GET /api/admin/screens/:id/logs)

```bash
# Get recent logs with filters
curl -X GET "http://localhost:5000/api/admin/screens/1/logs?limit=50&level=ERROR" \
  -H "Cookie: connect.sid=YOUR_SESSION"
```

### 4. Request Diagnostics Upload (POST /api/admin/screens/:id/request-diagnostics-upload)

```bash
curl -X POST http://localhost:5000/api/admin/screens/1/request-diagnostics-upload \
  -H "Cookie: connect.sid=YOUR_SESSION"
```

**Expected:** `{ "success": true }`

The screen's `diagnosticsRequestedAt` is now set. On next sync, the device will upload logs.

### 5. Health Status Computation

The health status is computed based on:
- **HEALTHY**: Online within 1 hour, <3 critical errors
- **ATTENTION**: Offline 1-24 hours, or 1-2 critical errors
- **ERROR**: Offline >24 hours, or >=3 critical errors

Critical errors: PLAYBACK_STALLED_DETECTED, MEDIA_FILE_MISSING, any ERROR level

### 6. Android App Testing

**DeviceLogger Usage:**
```kotlin
val logger = DeviceLogger.getInstance(context)

// Log info event
logger.logInfo(DeviceLogEvent.EVENT_APP_STARTED)

// Log warning with payload
logger.logWarn(DeviceLogEvent.EVENT_STORAGE_LOW, mapOf("available_mb" to 100))

// Log error with exception
logger.logError(DeviceLogEvent.EVENT_MEDIA_DECODE_ERROR, exception, mapOf("media_id" to 123))
```

**Stall Detection:**
- Stall threshold: 5 minutes without playback advance
- Check interval: 1 minute
- Recovery: Attempts forced advance, then full restart

**Privacy Safeguards:**
- Sensitive fields (jwt, token, password, api_key, secret, credential, auth) are automatically redacted
- Stack traces only included in debug builds
- Logs use ring buffer to prevent unbounded storage

### 7. Admin UI Testing

1. Navigate to Screens page
2. Click on a screen to view details
3. Click "View Diagnostics" button
4. Verify:
   - Health status badge shows correct color (green/yellow/red)
   - Device info displays correctly
   - Recent errors list shows if any
   - Log viewer filters work (level, event type, date)
   - "Request Diagnostics Upload" button triggers upload on device

### 8. Retention Testing

```sql
-- Verify old logs are cleaned up (should run hourly)
SELECT COUNT(*) FROM screen_logs WHERE created_at < NOW() - INTERVAL '14 days';
-- Expected: 0 (old logs deleted)
```

## Security Considerations

1. **Token Authentication**: Log ingestion uses screen token, not user session
2. **Rate Limiting**: 1 request per 60 seconds per screen
3. **Payload Sanitization**: Sensitive fields are redacted before storage
4. **Organization Isolation**: Logs are scoped to organization
5. **Admin-Only Access**: Retrieval endpoints require admin role

## Troubleshooting

### Logs Not Appearing
1. Check device has network connectivity
2. Verify screen token is correct
3. Check rate limiting (wait 60 seconds between uploads)
4. Verify logs exist locally: `SELECT COUNT(*) FROM device_logs`

### Health Status Incorrect
1. Check lastHeartbeat timestamp on screen record
2. Verify recent errors count matches expectations
3. Check heartbeat endpoint is being called regularly

### Stall Detection Not Working
1. Verify STALL_THRESHOLD_MS is appropriate for content
2. Check stall handler is started in onCreate
3. Verify lastAdvanceTime is being updated on item changes

## Database Schema

```sql
CREATE TABLE screen_logs (
  id SERIAL PRIMARY KEY,
  screen_id INTEGER NOT NULL REFERENCES screens(id) ON DELETE CASCADE,
  organization_id INTEGER REFERENCES organizations(id) ON DELETE CASCADE,
  device_id TEXT,
  timestamp TIMESTAMP NOT NULL,
  level TEXT NOT NULL,  -- INFO, WARN, ERROR
  event_type TEXT NOT NULL,
  app_version TEXT,
  device_model TEXT,
  android_version TEXT,
  payload TEXT,  -- JSON string
  created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX idx_screen_logs_screen_id ON screen_logs(screen_id);
CREATE INDEX idx_screen_logs_timestamp ON screen_logs(timestamp);
CREATE INDEX idx_screen_logs_level ON screen_logs(level);
CREATE INDEX idx_screen_logs_event_type ON screen_logs(event_type);
```

## API Rate Limits

| Endpoint | Limit | Window |
|----------|-------|--------|
| POST /api/screens/:token/logs | 1 | 60 seconds per screen |
| GET /api/admin/screens/:id/diagnostics | 60 | 60 seconds per IP |
| GET /api/admin/screens/:id/logs | 60 | 60 seconds per IP |
| POST /api/admin/screens/:id/request-diagnostics-upload | 60 | 60 seconds per IP |
