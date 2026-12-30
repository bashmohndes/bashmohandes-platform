package com.bashmohandis.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.Executor;

/**
 * Native owner biometric gate using the Android framework BiometricPrompt
 * (API 28+). No third-party dependency, no secret material in the APK:
 * a successful prompt only proves the device holder is present; the web
 * layer must still verify the server-side admin role before opening
 * anything. Device credential (PIN/pattern/password) is allowed as the
 * system fallback, exactly as the OS prompt offers it.
 */
@CapacitorPlugin(name = "OwnerBiometric")
public class OwnerBiometricPlugin extends Plugin {

    private CancellationSignal cancellationSignal;

    private static String availabilityCode(Context ctx) {
        if (Build.VERSION.SDK_INT < 28) return "unsupported_os";
        if (Build.VERSION.SDK_INT >= 29) {
            BiometricManager bm = ctx.getSystemService(BiometricManager.class);
            if (bm == null) return "no_hardware";
            int result;
            if (Build.VERSION.SDK_INT >= 30) {
                result = bm.canAuthenticate(
                        BiometricManager.Authenticators.BIOMETRIC_STRONG
                                | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            } else {
                result = bm.canAuthenticate();
            }
            switch (result) {
                case BiometricManager.BIOMETRIC_SUCCESS:
                    return "available";
                case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE:
                    return "no_hardware";
                case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED:
                    return "none_enrolled";
                case BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE:
                    return "hw_unavailable";
                case BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED:
                    return "security_update_required";
                default:
                    return "unavailable";
            }
        }
        // API 28: no BiometricManager yet — feature + secure lock screen check.
        PackageManager pm = ctx.getPackageManager();
        boolean hasFingerprint = pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        boolean secure = km != null && km.isDeviceSecure();
        if (!hasFingerprint && !secure) return "no_hardware";
        if (!secure) return "none_enrolled";
        return "available";
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        String code = availabilityCode(getContext());
        JSObject ret = new JSObject();
        ret.put("available", "available".equals(code));
        ret.put("code", code);
        ret.put("sdk", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    private static String mapError(int errorCode) {
        switch (errorCode) {
            case BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED:
                return "cancelled";
            case BiometricPrompt.BIOMETRIC_ERROR_CANCELED:
                return "cancelled";
            case BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT:
                return "lockout";
            case BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT_PERMANENT:
                return "lockout_permanent";
            case BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS:
                return "none_enrolled";
            case BiometricPrompt.BIOMETRIC_ERROR_HW_NOT_PRESENT:
                return "no_hardware";
            case BiometricPrompt.BIOMETRIC_ERROR_HW_UNAVAILABLE:
                return "hw_unavailable";
            case BiometricPrompt.BIOMETRIC_ERROR_NO_DEVICE_CREDENTIAL:
                return "no_device_credential";
            case BiometricPrompt.BIOMETRIC_ERROR_TIMEOUT:
                return "timeout";
            case BiometricPrompt.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED:
                return "security_update_required";
            default:
                return "failed";
        }
    }

    @PluginMethod
    public void authenticate(final PluginCall call) {
        String availability = availabilityCode(getContext());
        if (!"available".equals(availability)) {
            call.reject("Biometric unavailable: " + availability, availability);
            return;
        }
        final String title = call.getString("title", "علومك");
        final String subtitle = call.getString("subtitle", "تحقق من الهوية للمتابعة");
        getActivity().runOnUiThread(() -> {
            try {
                Executor executor = getActivity().getMainExecutor();
                BiometricPrompt.Builder builder = new BiometricPrompt.Builder(getContext())
                        .setTitle(title)
                        .setSubtitle(subtitle)
                        .setConfirmationRequired(false);
                if (Build.VERSION.SDK_INT >= 30) {
                    builder.setAllowedAuthenticators(
                            BiometricManager.Authenticators.BIOMETRIC_STRONG
                                    | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                } else {
                    // API 28-29 equivalent of allowing the device credential.
                    builder.setDeviceCredentialAllowed(true);
                }
                BiometricPrompt prompt = builder.build();
                cancellationSignal = new CancellationSignal();
                prompt.authenticate(cancellationSignal, executor,
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationError(int errorCode, CharSequence errString) {
                                call.reject(String.valueOf(errString), mapError(errorCode));
                            }

                            @Override
                            public void onAuthenticationSucceeded(
                                    BiometricPrompt.AuthenticationResult result) {
                                JSObject ret = new JSObject();
                                ret.put("success", true);
                                call.resolve(ret);
                            }

                            @Override
                            public void onAuthenticationFailed() {
                                // Single non-matching attempt; the OS prompt stays
                                // open and will error out itself on lockout/cancel.
                            }
                        });
            } catch (Exception e) {
                call.reject("Biometric prompt failed", "failed");
            }
        });
    }
}
