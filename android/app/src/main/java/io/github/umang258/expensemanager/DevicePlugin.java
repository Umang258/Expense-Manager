package io.github.umang258.expensemanager;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.DocumentsContract;
import android.view.Window;
import androidx.activity.result.ActivityResult;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.TreeMap;

/** What a web page can't do by itself inside an app. Used by src/native/device.js. */
@CapacitorPlugin(name = "Device")
public class DevicePlugin extends Plugin {

    private Uri target;

    /**
     * Asks where to save a file. The contents follow in writeFile, because Android would crash
     * if a large file were kept while another app is open.
     */
    @PluginMethod
    public void chooseFile(PluginCall call) {
        target = null;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name"));
        try {
            startActivityForResult(call, intent, "fileChosen");
        } catch (ActivityNotFoundException e) {
            call.reject("This device has no app for saving files.");
        }
    }

    @ActivityCallback
    private void fileChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() == Activity.RESULT_OK && data != null) target = data.getData();
        call.resolve(new JSObject().put("chosen", target != null));
    }

    /** Writes the next part of the chosen file. The first part replaces what was there. */
    @PluginMethod
    public void writeFile(PluginCall call) {
        if (target == null) {
            call.reject("The file could not be saved. Please try again.");
            return;
        }
        String mode = Boolean.TRUE.equals(call.getBoolean("first")) ? "wt" : "wa";
        try (OutputStream out = getContext().getContentResolver().openOutputStream(target, mode)) {
            if (out == null) throw new IOException("No file");
            out.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
        } catch (IOException | RuntimeException e) {
            deleteTarget();
            call.reject("The file could not be saved. Check that there is enough space.");
            return;
        }
        call.resolve();
    }

    // Half a backup is worse than none
    private void deleteTarget() {
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), target);
        } catch (Exception ignored) {
            // Some apps don't allow it
        }
        target = null;
    }

    // ---- Automatic backups, in a folder that the user chose ----

    // Only files with exactly this kind of name are ever deleted
    private static final String AUTO_NAME = "expense-manager-auto-\\d{4}-\\d{2}-\\d{2}-\\d{6}\\.json";
    private static final String UNFINISHED = "unfinished";

    private Uri autoFile;
    private long autoBytes;

    private SharedPreferences autoStore() {
        return getContext().getSharedPreferences("autoBackup", Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void chooseFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
            // Android doesn't allow the Downloads folder itself, so start in Documents
            .putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Documents"));
        try {
            startActivityForResult(call, intent, "folderChosen");
        } catch (ActivityNotFoundException e) {
            call.reject("This device has no app for choosing folders.");
        }
    }

    @ActivityCallback
    private void folderChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            call.resolve(new JSObject());
            return;
        }
        Uri folder = data.getData();
        try {
            // Without this, the permission would end when the phone restarts
            getContext().getContentResolver().takePersistableUriPermission(folder, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (SecurityException e) {
            call.reject("This folder can't be used. Choose another one.");
            return;
        }
        String path = DocumentsContract.getTreeDocumentId(folder);
        call.resolve(new JSObject().put("folder", folder.toString()).put("name", path.substring(path.indexOf(':') + 1)));
    }

    @PluginMethod
    public void releaseFolder(PluginCall call) {
        try {
            getContext().getContentResolver().releasePersistableUriPermission(Uri.parse(call.getString("folder", "")), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (SecurityException ignored) {
            // The user already took it back in Android's settings
        }
        call.resolve();
    }

    @PluginMethod
    public void startAutoFile(PluginCall call) {
        try {
            // Left behind if Android closed the app in the middle of a backup
            deleteQuietly(autoStore().getString(UNFINISHED, null));
            Uri tree = Uri.parse(call.getString("folder", ""));
            Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
            autoFile = DocumentsContract.createDocument(getContext().getContentResolver(), parent, "application/json", call.getString("name", ""));
            if (autoFile == null) throw new IOException("No file");
            autoStore().edit().putString(UNFINISHED, autoFile.toString()).commit();
            autoBytes = 0;
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("The backup folder can't be used any more. Choose it again.");
        }
    }

    @PluginMethod
    public void writeAutoFile(PluginCall call) {
        byte[] bytes = call.getString("text", "").getBytes(StandardCharsets.UTF_8);
        try (OutputStream out = getContext().getContentResolver().openOutputStream(autoFile, "wa")) {
            if (out == null) throw new IOException("No file");
            out.write(bytes);
            autoBytes += bytes.length;
        } catch (IOException | RuntimeException e) {
            deleteQuietly(autoFile == null ? null : autoFile.toString());
            call.reject("The backup could not be written. Check that there is enough space.");
            return;
        }
        call.resolve();
    }

    /** Checks that everything was written, and then deletes the oldest automatic backups. */
    @PluginMethod
    public void finishAutoFile(PluginCall call) {
        long size = 0;
        try (InputStream in = getContext().getContentResolver().openInputStream(autoFile)) {
            if (in == null) throw new IOException("No file");
            byte[] buffer = new byte[65536];
            for (int read; (read = in.read(buffer)) > 0; ) size += read;
            if (size != autoBytes) throw new IOException("Not complete");
        } catch (IOException | RuntimeException e) {
            deleteQuietly(autoFile == null ? null : autoFile.toString());
            call.reject("The backup was not saved completely, so it was removed. It will be tried again.");
            return;
        }
        autoStore().edit().remove(UNFINISHED).commit();
        autoFile = null;
        deleteOld(Uri.parse(call.getString("folder", "")), call.getInt("keep", 10));
        call.resolve();
    }

    private void deleteOld(Uri tree, int keep) {
        TreeMap<String, String> found = new TreeMap<>(); // the names begin with the date, so this is oldest first
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        String[] columns = { DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_DOCUMENT_ID };
        try (Cursor files = getContext().getContentResolver().query(children, columns, null, null, null)) {
            while (files != null && files.moveToNext()) {
                String name = files.getString(0);
                if (name != null && name.matches(AUTO_NAME)) found.put(name, files.getString(1));
            }
        } catch (RuntimeException e) {
            return; // the new backup is saved, and old ones can be deleted next time
        }
        while (found.size() > keep) deleteQuietly(DocumentsContract.buildDocumentUriUsingTree(tree, found.pollFirstEntry().getValue()).toString());
    }

    private void deleteQuietly(String uri) {
        if (uri == null) return;
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), Uri.parse(uri));
        } catch (Exception ignored) {
            // Already gone, or the folder is
        }
        autoStore().edit().remove(UNFINISHED).commit();
    }

    // ---- App icon ----

    private static final String[] ICONS = { "Green", "Blue", "Violet", "Orange", "Rose", "Dark" };

    private ComponentName icon(String name) {
        return new ComponentName(getContext().getPackageName(), "io.github.umang258.expensemanager.Icon" + name);
    }

    @PluginMethod
    public void getIcon(PluginCall call) {
        String current = ICONS[0];
        for (String name : ICONS) {
            if (getContext().getPackageManager().getComponentEnabledSetting(icon(name)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) current = name;
        }
        call.resolve(new JSObject().put("name", current));
    }

    @PluginMethod
    public void setIcon(PluginCall call) {
        String chosen = call.getString("name", "");
        if (!java.util.Arrays.asList(ICONS).contains(chosen)) {
            call.reject("Unknown icon");
            return;
        }
        PackageManager manager = getContext().getPackageManager();
        // The new one first, so that the app always has an icon
        manager.setComponentEnabledSetting(icon(chosen), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (String name : ICONS) {
            if (!name.equals(chosen)) manager.setComponentEnabledSetting(icon(name), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
        }
        call.resolve();
    }

    // "Save as PDF" has no margins of its own, so the text would touch the edge of the paper.
    // The web view reads them in the printer's dots as if there were 72 to an inch, so 500
    // (half an inch) would become two inches at 300 dots.
    private static PrintAttributes withMargins(PrintAttributes from) {
        int dots = from.getResolution() == null ? 300 : from.getResolution().getHorizontalDpi();
        int margin = 500 * 72 / Math.max(72, dots);
        PrintAttributes.Builder to = new PrintAttributes.Builder().setMinMargins(new PrintAttributes.Margins(margin, margin, margin, margin));
        if (from.getMediaSize() != null) to.setMediaSize(from.getMediaSize());
        if (from.getResolution() != null) to.setResolution(from.getResolution());
        if (from.getColorMode() != 0) to.setColorMode(from.getColorMode());
        if (from.getDuplexMode() != 0) to.setDuplexMode(from.getDuplexMode());
        return to.build();
    }

    /** Opens Android's print window, which can save a PDF. Resolves when it has closed. */
    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "Document");
        getActivity().runOnUiThread(() -> {
            PrintDocumentAdapter page = getBridge().getWebView().createPrintDocumentAdapter(name);
            PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                @Override
                public void onStart() {
                    page.onStart();
                }

                @Override
                public void onLayout(PrintAttributes before, PrintAttributes after, CancellationSignal cancel, LayoutResultCallback callback, Bundle extras) {
                    page.onLayout(before, withMargins(after), cancel, callback, extras);
                }

                @Override
                public void onWrite(PageRange[] pages, ParcelFileDescriptor file, CancellationSignal cancel, WriteResultCallback callback) {
                    page.onWrite(pages, file, cancel, callback);
                }

                @Override
                public void onFinish() {
                    page.onFinish();
                    call.resolve();
                }
            };
            PrintAttributes attributes = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
            PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (manager == null) call.reject("This device can't print or save PDFs.");
            else manager.print(name, adapter, attributes);
        });
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        Intent send = new Intent(Intent.ACTION_SEND)
            .setType("text/plain")
            .putExtra(Intent.EXTRA_SUBJECT, call.getString("title"))
            .putExtra(Intent.EXTRA_TEXT, call.getString("text"));
        getActivity().startActivity(Intent.createChooser(send, call.getString("title")));
        call.resolve();
    }

    /** A page can put the cursor in a field, but the keyboard would stay closed. */
    @PluginMethod
    public void showKeyboard(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            getBridge().getWebView().requestFocus();
            WindowCompat.getInsetsController(getActivity().getWindow(), getBridge().getWebView()).show(WindowInsetsCompat.Type.ime());
            call.resolve();
        });
    }

    @PluginMethod
    public void widgetState(PluginCall call) {
        boolean canAdd = AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported();
        call.resolve(new JSObject().put("canAdd", canAdd).put("inUse", Widgets.inUse(getContext())));
    }

    /** Android asks the user before it adds the widget. */
    @PluginMethod
    public void addWidget(PluginCall call) {
        ComponentName widget = new ComponentName(getContext(), Widgets.byName(call.getString("name")));
        if (AppWidgetManager.getInstance(getContext()).requestPinAppWidget(widget, null, null)) call.resolve();
        else call.reject("The widget could not be added from here. Add it from the home screen.");
    }

    @PluginMethod
    public void showInWidgets(PluginCall call) {
        Widgets.show(getContext(), call.getString("summary", "{}"));
        call.resolve();
    }

    /** Makes the bars at the top and bottom of the screen match the app's theme. */
    @PluginMethod
    public void setBars(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark"));
        int color = Color.parseColor(call.getString("color", "#ffffff"));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            window.getDecorView().setBackgroundColor(color);
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
            bars.setAppearanceLightStatusBars(!dark);
            bars.setAppearanceLightNavigationBars(!dark);
            call.resolve();
        });
    }
}
