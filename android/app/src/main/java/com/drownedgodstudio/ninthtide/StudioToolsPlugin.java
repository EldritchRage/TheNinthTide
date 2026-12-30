package com.drownedgodstudio.ninthtide;

import android.Manifest;
import android.content.ContentUris;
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

@CapacitorPlugin(name = "StudioTools", permissions = { @Permission(alias = "calendar", strings = { Manifest.permission.READ_CALENDAR }) })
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
        String[] projection = { CalendarContract.Calendars._ID, CalendarContract.Calendars.CALENDAR_DISPLAY_NAME };
        try (Cursor cursor = getContext().getContentResolver().query(CalendarContract.Calendars.CONTENT_URI, projection, CalendarContract.Calendars.VISIBLE + "=1", null, null)) {
            if (cursor != null) while (cursor.moveToNext()) { JSObject item = new JSObject(); item.put("id", cursor.getString(0)); item.put("name", cursor.getString(1)); items.put(item); }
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
