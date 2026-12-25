package io.github.umang258.expensemanager;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Fingerprint or face unlock. Used by src/native/fingerprint.js.
 *
 * The phone's key store holds a key that never leaves it, and that works once after each check
 * of the person. The app's secret is stored encrypted with that key. So the check can't be
 * skipped by changing the app, and nothing about the fingerprint or face reaches the app.
 */
@CapacitorPlugin(name = "Unlock")
public class UnlockPlugin extends Plugin {

    private static final String STORE = "AndroidKeyStore";
    private static final String KEY = "unlock";
    private static final String CANCELLED = "CANCELLED";

    private interface Work {
        JSObject run(Cipher cipher) throws GeneralSecurityException;
    }

    @PluginMethod
    public void possible(PluginCall call) {
        int answer = BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        call.resolve(new JSObject().put("possible", answer == BiometricManager.BIOMETRIC_SUCCESS));
    }

    /** Encrypts the secret with a new key. */
    @PluginMethod
    public void seal(PluginCall call) {
        try {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
            generator.init(
                new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .setUserAuthenticationRequired(true)
                    // Someone who adds their own fingerprint to the phone must not get in
                    .setInvalidatedByBiometricEnrollment(true)
                    .build()
            );
            Cipher cipher = newCipher();
            cipher.init(Cipher.ENCRYPT_MODE, generator.generateKey());
            byte[] secret = decode(call.getString("secret", ""));
            ask(call, cipher, (ready) -> new JSObject().put("data", encode(ready.doFinal(secret))).put("iv", encode(ready.getIV())));
        } catch (Exception e) {
            call.reject("This phone can't unlock the app this way. You can keep using your PIN.");
        }
    }

    /** Decrypts what seal returned. */
    @PluginMethod
    public void open(PluginCall call) {
        try {
            KeyStore store = KeyStore.getInstance(STORE);
            store.load(null);
            SecretKey key = (SecretKey) store.getKey(KEY, null);
            if (key == null) throw new KeyPermanentlyInvalidatedException();
            Cipher cipher = newCipher();
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, decode(call.getString("iv", ""))));
            byte[] data = decode(call.getString("data", ""));
            ask(call, cipher, (ready) -> new JSObject().put("secret", encode(ready.doFinal(data))));
        } catch (KeyPermanentlyInvalidatedException e) {
            call.reject("The fingerprints or faces on this phone have changed. Use your PIN, then turn fingerprint unlock off and on again in Settings.");
        } catch (Exception e) {
            call.reject("That did not work. Use your PIN instead.");
        }
    }

    @PluginMethod
    public void forget(PluginCall call) {
        try {
            KeyStore store = KeyStore.getInstance(STORE);
            store.load(null);
            store.deleteEntry(KEY);
        } catch (Exception ignored) {
            // It opens nothing once the app has removed the encrypted secret
        }
        call.resolve();
    }

    private void ask(PluginCall call, Cipher cipher, Work work) {
        getActivity().runOnUiThread(() -> {
            // Android would ignore the request without an answer
            if (!getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED)) {
                call.reject("The app was closed", CANCELLED);
                return;
            }
            BiometricPrompt prompt = new BiometricPrompt(getActivity(), ContextCompat.getMainExecutor(getContext()), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    try {
                        call.resolve(work.run(result.getCryptoObject().getCipher()));
                    } catch (GeneralSecurityException | RuntimeException e) {
                        call.reject("That did not work. Use your PIN instead.");
                    }
                }

                @Override
                public void onAuthenticationError(int code, @NonNull CharSequence message) {
                    boolean cancelled = code == BiometricPrompt.ERROR_USER_CANCELED || code == BiometricPrompt.ERROR_NEGATIVE_BUTTON || code == BiometricPrompt.ERROR_CANCELED;
                    if (cancelled) call.reject("Fingerprint or face unlock was cancelled", CANCELLED);
                    else call.reject(message.toString());
                }
            });
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle("Open Expense Manager")
                .setNegativeButtonText("Use PIN")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .setConfirmationRequired(false)
                .build();
            prompt.authenticate(info, new BiometricPrompt.CryptoObject(cipher));
        });
    }

    private static Cipher newCipher() throws GeneralSecurityException {
        return Cipher.getInstance("AES/GCM/NoPadding");
    }

    private static String encode(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.NO_WRAP);
    }

    private static byte[] decode(String text) {
        return Base64.decode(text, Base64.NO_WRAP);
    }
}
