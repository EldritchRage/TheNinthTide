package com.drownedgodstudio.ninthtide;

import com.getcapacitor.BridgeActivity;
import android.content.Intent;
import android.os.Bundle;
import java.util.UUID;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StudioToolsPlugin.class);
        captureInquiry(getIntent());
        super.onCreate(savedInstanceState);
    }
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (captureInquiry(intent) && bridge != null) bridge.triggerWindowJSEvent("ninthtideInquiryShared");
    }
    private boolean captureInquiry(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction()) || !"text/plain".equals(intent.getType())) return false;
        CharSequence shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (shared == null || shared.toString().trim().isEmpty()) return false;
        String text = shared.toString();
        getSharedPreferences("studio-intake", 0).edit().putString("text", text.substring(0, Math.min(text.length(), 10000))).putString("id", UUID.randomUUID().toString()).apply();
        intent.removeExtra(Intent.EXTRA_TEXT);
        return true;
    }
}
