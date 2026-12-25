package io.github.umang258.expensemanager;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The home screen widgets. They can't read the records, so they show a summary that the app
 * leaves here (src/native/widgets.js). While the lock is on, the summary has no records in it.
 */
public final class Widgets {

    private static final int WEEKS = 16;
    private static final int[] SHADES = { 0x33888888, 0x5516A34A, 0x8816A34A, 0xBB16A34A, 0xFF16A34A };

    private Widgets() {}

    /** Income and expenses this month. */
    public static class Month extends AppWidgetProvider {

        @Override
        public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            manager.updateAppWidget(ids, month(context));
        }
    }

    /** Spending on each day of the last 16 weeks, and the streak. */
    public static class Days extends AppWidgetProvider {

        @Override
        public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            manager.updateAppWidget(ids, days(context));
        }
    }

    /** Opens the app ready to type an entry. */
    public static class Add extends AppWidgetProvider {

        @Override
        public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_add);
            views.setOnClickPendingIntent(android.R.id.background, open(context, true));
            manager.updateAppWidget(ids, views);
        }
    }

    static Class<?> byName(String name) {
        if ("month".equals(name)) return Month.class;
        if ("days".equals(name)) return Days.class;
        return Add.class;
    }

    private static int[] ids(Context context, Class<?> widget) {
        return AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context, widget));
    }

    /** True if a widget that shows records is on the home screen. */
    static boolean inUse(Context context) {
        return ids(context, Month.class).length + ids(context, Days.class).length > 0;
    }

    private static SharedPreferences store(Context context) {
        return context.getSharedPreferences("widgets", Context.MODE_PRIVATE);
    }

    static void show(Context context, String summary) {
        store(context).edit().putString("summary", summary).commit();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] month = ids(context, Month.class);
        if (month.length > 0) manager.updateAppWidget(month, month(context));
        int[] days = ids(context, Days.class);
        if (days.length > 0) manager.updateAppWidget(days, days(context));
    }

    private static JSONObject summary(Context context) {
        try {
            return new JSONObject(store(context).getString("summary", "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    /** Shows a note instead of the records if there is nothing to show. */
    private static boolean ready(RemoteViews views, JSONObject summary) {
        boolean ready = summary.has("month");
        views.setViewVisibility(R.id.content, ready ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.note, ready ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.note, summary.optBoolean("hidden") ? "Hidden for your privacy" : "Open the app once to fill this in");
        return ready;
    }

    private static RemoteViews month(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_month);
        views.setOnClickPendingIntent(android.R.id.background, open(context, false));
        views.setOnClickPendingIntent(R.id.add, open(context, true));
        JSONObject summary = summary(context);
        LocalDate today = LocalDate.now();
        views.setTextViewText(R.id.title, today.format(DateTimeFormatter.ofPattern("MMMM", Locale.ENGLISH)));
        if (ready(views, summary)) {
            // The app may not have been opened since the month began
            boolean current = summary.optString("month").equals(today.toString().substring(0, 7));
            String zero = summary.optString("zero");
            views.setTextViewText(R.id.income, current ? summary.optString("income") : zero);
            views.setTextViewText(R.id.expense, current ? summary.optString("expense") : zero);
        }
        return views;
    }

    private static RemoteViews days(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_days);
        views.setOnClickPendingIntent(android.R.id.background, open(context, false));
        JSONObject summary = summary(context);
        if (ready(views, summary)) {
            LocalDate today = LocalDate.now();
            // Yesterday counts, because today isn't over
            boolean going = summary.optString("lastDay").compareTo(today.minusDays(1).toString()) >= 0;
            int streak = going ? summary.optInt("streak") : 0;
            views.setTextViewText(R.id.streak, streak == 1 ? "1 day in a row" : streak + " days in a row");
            views.setImageViewBitmap(R.id.days, squares(summary.optJSONObject("levels"), today));
        }
        return views;
    }

    // One column for each week, from Monday to Sunday
    private static Bitmap squares(JSONObject levels, LocalDate today) {
        int size = 26;
        int step = 32;
        Bitmap bitmap = Bitmap.createBitmap(WEEKS * step - 6, 7 * step - 6, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        LocalDate day = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).minusWeeks(WEEKS - 1);
        for (int i = 0; !day.isAfter(today); i++, day = day.plusDays(1)) {
            int level = levels == null ? 0 : levels.optInt(day.toString());
            paint.setColor(SHADES[Math.max(0, Math.min(level, SHADES.length - 1))]);
            float x = (i / 7) * step;
            float y = (i % 7) * step;
            canvas.drawRoundRect(x, y, x + size, y + size, 6, 6, paint);
        }
        return bitmap;
    }

    private static PendingIntent open(Context context, boolean add) {
        Intent intent = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (add) intent.setAction(Intent.ACTION_VIEW).setData(Uri.parse("expense-manager://add"));
        else intent.setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return PendingIntent.getActivity(context, add ? 1 : 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
