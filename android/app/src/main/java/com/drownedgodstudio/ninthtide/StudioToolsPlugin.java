package com.drownedgodstudio.ninthtide;

import android.Manifest;
import android.content.ContentUris;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import java.util.Calendar;
import java.util.TimeZone;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name = "StudioTools", permissions = { @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR }), @Permission(alias = "calendarWrite", strings = { Manifest.permission.WRITE_CALENDAR, Manifest.permission.READ_CALENDAR }) })
public class StudioToolsPlugin extends Plugin {
    @PluginMethod
    public void pendingInquiry(PluginCall call) {
        String text = getContext().getSharedPreferences("studio-intake", 0).getString("text", "");
        String id = getContext().getSharedPreferences("studio-intake", 0).getString("id", "");
        JSObject result = new JSObject(); result.put("text", text); result.put("id", id); call.resolve(result);
    }
    @PluginMethod
    public void acknowledgeInquiry(PluginCall call) {
        String saved = getContext().getSharedPreferences("studio-intake", 0).getString("id", "");
        if (saved.equals(call.getString("id", ""))) getContext().getSharedPreferences("studio-intake", 0).edit().clear().apply();
        call.resolve();
    }
    @PluginMethod
    public void calendars(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) { requestPermissionForAlias("calendar", call, "calendarPermission"); return; }
        listCalendars(call);
    }
    @PermissionCallback
    private void calendarPermission(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) { call.reject("Calendar access was not allowed."); return; }
        listCalendars(call);
    }
    private void listCalendars(PluginCall call) {
        JSArray items = new JSArray();
        String[] projection = { CalendarContract.Calendars._ID, CalendarContract.Calendars.CALENDAR_DISPLAY_NAME, CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL, CalendarContract.Calendars.ACCOUNT_NAME };
        try (Cursor cursor = getContext().getContentResolver().query(CalendarContract.Calendars.CONTENT_URI, projection, CalendarContract.Calendars.VISIBLE + "=1", null, null)) {
            if (cursor != null) while (cursor.moveToNext()) { JSObject item = new JSObject(); item.put("id", cursor.getString(0)); item.put("name", cursor.getString(1)); item.put("accessLevel", cursor.isNull(2) ? 0 : cursor.getInt(2)); item.put("account", cursor.isNull(3) ? "" : cursor.getString(3)); items.put(item); }
            JSObject result = new JSObject(); result.put("calendars", items); call.resolve(result);
        } catch (Exception error) { call.reject("Unable to read Android calendars."); }
    }
    @PluginMethod
    public void calendarBusy(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) { call.reject("Allow calendar access before syncing."); return; }
        String calendarId = call.getString("calendarId", "");
        if (!calendarId.matches("[0-9]+")) { call.reject("Select a calendar."); return; }
        long start = System.currentTimeMillis() - 86400000L;
        long end = System.currentTimeMillis() + 90L * 86400000L;
        Uri.Builder builder = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(builder, start); ContentUris.appendId(builder, end);
        try (Cursor selected = getContext().getContentResolver().query(CalendarContract.Calendars.CONTENT_URI, new String[] { CalendarContract.Calendars._ID }, CalendarContract.Calendars._ID + "=?", new String[] { calendarId }, null)) {
            if (selected == null || !selected.moveToFirst()) { call.reject("The selected calendar is no longer available. Select it again."); return; }
        } catch (Exception error) { call.reject("Unable to verify the selected calendar."); return; }
        String[] projection = { CalendarContract.Instances.BEGIN, CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY, CalendarContract.Events.EVENT_COLOR, CalendarContract.Instances.TITLE, CalendarContract.Instances.DESCRIPTION };
        String selection = CalendarContract.Instances.CALENDAR_ID + "=? AND (" + CalendarContract.Instances.STATUS + " IS NULL OR " + CalendarContract.Instances.STATUS + "!=?) AND (" + CalendarContract.Instances.AVAILABILITY + " IS NULL OR " + CalendarContract.Instances.AVAILABILITY + "!=?)";
        String[] arguments = { calendarId, String.valueOf(CalendarContract.Events.STATUS_CANCELED), String.valueOf(CalendarContract.Events.AVAILABILITY_FREE) };
        JSArray blocks = new JSArray();
        try (Cursor cursor = getContext().getContentResolver().query(builder.build(), projection, selection, arguments, CalendarContract.Instances.BEGIN + " ASC")) {
            if (cursor != null) while (cursor.moveToNext()) {
                if (blocks.length() >= 2000) { call.reject("Too many calendar events. Choose a smaller calendar."); return; }
                long from = cursor.getLong(0), until = cursor.getLong(1);
                if (cursor.getInt(2) == 1) {
                    String zone = call.getString("timeZone", "America/Chicago");
                    from = allDayBoundary(from, zone);
                    until = allDayBoundary(until, zone);
                }
                if (until <= from) { call.reject("An invalid calendar event needs review before syncing."); return; }
                JSObject block = new JSObject(); block.put("startMillis", from); block.put("endMillis", until); block.put("category", hasTotallyKyleMarker(cursor.isNull(4) ? "" : cursor.getString(4), cursor.isNull(5) ? "" : cursor.getString(5)) ? "tattoo" : (cursor.isNull(3) ? "unknown" : categoryForColor(cursor.getInt(3)))); blocks.put(block);
            }
            JSObject result = new JSObject(); result.put("blocks", blocks); result.put("timeZone", call.getString("timeZone", "America/Chicago")); result.put("windowStartMillis", start); result.put("windowEndMillis", end); call.resolve(result);
        } catch (Exception error) { call.reject("Calendar sync failed. Your saved busy times have not been cleared."); }
    }
    // Kyle Dec 30 2026: write approved bookings to the Google Family calendar so
    // Shelby/Tricia see them (FamilyWall calendars are read-only on Android).
    @PluginMethod
    public void writeCalendarEvent(PluginCall call) {
        if (getPermissionState("calendarWrite") != PermissionState.GRANTED) { requestPermissionForAlias("calendarWrite", call, "calendarWritePermission"); return; }
        insertCalendarEvent(call);
    }
    @PermissionCallback
    private void calendarWritePermission(PluginCall call) {
        if (getPermissionState("calendarWrite") != PermissionState.GRANTED) { call.reject("Calendar write access was not allowed."); return; }
        insertCalendarEvent(call);
    }
    private void insertCalendarEvent(PluginCall call) {
        String calendarId = call.getString("calendarId", "");
        String title = call.getString("title", "");
        long start = call.getLong("startMillis", 0L);
        long end = call.getLong("endMillis", 0L);
        if (!calendarId.matches("[0-9]+") || title.isEmpty() || start <= 0 || end <= start) { call.reject("Invalid calendar event."); return; }
        try (Cursor cal = getContext().getContentResolver().query(CalendarContract.Calendars.CONTENT_URI,
                new String[] { CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL },
                CalendarContract.Calendars._ID + "=?", new String[] { calendarId }, null)) {
            if (cal == null || !cal.moveToFirst()) { call.reject("The selected write calendar is no longer available."); return; }
            if (cal.getInt(0) < CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR) { call.reject("That calendar is read-only. Choose the Google Family calendar."); return; }
        } catch (Exception error) { call.reject("Unable to verify the write calendar."); return; }
        // Dedupe: same calendar, start, and title already present -> do not write twice.
        try (Cursor existing = getContext().getContentResolver().query(CalendarContract.Events.CONTENT_URI,
                new String[] { CalendarContract.Events._ID },
                CalendarContract.Events.CALENDAR_ID + "=? AND " + CalendarContract.Events.DTSTART + "=? AND " + CalendarContract.Events.TITLE + "=? AND " + CalendarContract.Events.DELETED + "=0",
                new String[] { calendarId, String.valueOf(start), title }, null)) {
            if (existing != null && existing.moveToFirst()) {
                JSObject result = new JSObject(); result.put("eventId", existing.getString(0)); result.put("duplicate", true); call.resolve(result); return;
            }
        } catch (Exception ignored) { }
        ContentValues values = new ContentValues();
        values.put(CalendarContract.Events.CALENDAR_ID, Long.parseLong(calendarId));
        values.put(CalendarContract.Events.TITLE, title);
        values.put(CalendarContract.Events.DESCRIPTION, call.getString("description", ""));
        values.put(CalendarContract.Events.DTSTART, start);
        values.put(CalendarContract.Events.DTEND, end);
        values.put(CalendarContract.Events.EVENT_TIMEZONE, call.getString("timeZone", "America/Chicago"));
        try {
            Uri uri = getContext().getContentResolver().insert(CalendarContract.Events.CONTENT_URI, values);
            if (uri == null) { call.reject("Calendar write failed."); return; }
            JSObject result = new JSObject(); result.put("eventId", uri.getLastPathSegment()); result.put("duplicate", false); call.resolve(result);
        } catch (Exception error) { call.reject("Calendar write failed: " + error.getMessage()); }
    }
    // Kyle rule Dec 30 2026: FamilyWall sends no member label or event color to Android,
    // so a TK / Totally Kyle marker in the title or description marks a blocking tattoo.
    // Titles are checked on-device only; only the category leaves the phone.
    private boolean hasTotallyKyleMarker(String title, String description) {
        String text = (title + " " + description).toLowerCase(java.util.Locale.US);
        if (text.contains("totally kyle")) return true;
        for (String token : text.split("[^a-z0-9]+")) if (token.equals("tk")) return true;
        return false;
    }
    private String categoryForColor(int color) {
        float[] hsv = new float[3]; android.graphics.Color.colorToHSV(color, hsv);
        if (hsv[1] < 0.25f || hsv[2] < 0.25f) return "unknown";
        float hue = hsv[0];
        if (hue < 15 || hue >= 345) return "bill";
        if (hue < 45) return "tattoo";
        if (hue < 80) return "obligation_yellow";
        if (hue >= 180 && hue < 270) return "obligation_blue";
        return "unknown";
    }
    private long allDayBoundary(long millis, String zone) {
        Calendar utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        utc.setTimeInMillis(millis);
        Calendar local = Calendar.getInstance(TimeZone.getTimeZone(zone));
        local.clear();
        local.set(utc.get(Calendar.YEAR), utc.get(Calendar.MONTH), utc.get(Calendar.DAY_OF_MONTH), 0, 0, 0);
        return local.getTimeInMillis();
    }
}
