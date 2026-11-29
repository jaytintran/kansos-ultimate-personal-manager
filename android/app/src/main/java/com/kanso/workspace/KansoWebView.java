package com.kanso.workspace;

import android.content.Context;
import android.text.InputType;
import android.util.AttributeSet;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import com.getcapacitor.CapacitorWebView;

public class KansoWebView extends CapacitorWebView {

    public KansoWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    @Override
    public InputConnection onCreateInputConnection(EditorInfo outAttrs) {
        InputConnection ic = super.onCreateInputConnection(outAttrs);
        if (outAttrs != null) {
            int typeClass = outAttrs.inputType & InputType.TYPE_MASK_CLASS;
            int variation = outAttrs.inputType & InputType.TYPE_MASK_VARIATION;
            if (typeClass == InputType.TYPE_CLASS_TEXT) {
                boolean isSensitiveOrLiteral =
                    variation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                    variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD ||
                    variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                    variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS ||
                    variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS ||
                    variation == InputType.TYPE_TEXT_VARIATION_URI;
                int capFlags =
                    InputType.TYPE_TEXT_FLAG_CAP_SENTENCES |
                    InputType.TYPE_TEXT_FLAG_CAP_WORDS |
                    InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS;
                if (!isSensitiveOrLiteral && (outAttrs.inputType & capFlags) == 0) {
                    outAttrs.inputType |= InputType.TYPE_TEXT_FLAG_CAP_SENTENCES;
                }
            }
        }
        return ic;
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        if (MainActivity.backgroundAudioActive && visibility != View.VISIBLE) {
            super.onWindowVisibilityChanged(View.VISIBLE);
            return;
        }
        super.onWindowVisibilityChanged(visibility);
    }

    @Override
    public void dispatchWindowVisibilityChanged(int visibility) {
        if (MainActivity.backgroundAudioActive && visibility != View.VISIBLE) {
            super.dispatchWindowVisibilityChanged(View.VISIBLE);
            return;
        }
        super.dispatchWindowVisibilityChanged(visibility);
    }

    @Override
    protected void onVisibilityChanged(View changedView, int visibility) {
        if (MainActivity.backgroundAudioActive && visibility != View.VISIBLE) {
            super.onVisibilityChanged(changedView, View.VISIBLE);
            return;
        }
        super.onVisibilityChanged(changedView, visibility);
    }

    @Override
    public int getWindowVisibility() {
        if (MainActivity.backgroundAudioActive) {
            return View.VISIBLE;
        }
        return super.getWindowVisibility();
    }

    @Override
    public boolean isShown() {
        if (MainActivity.backgroundAudioActive) {
            return true;
        }
        return super.isShown();
    }

    @Override
    public void onPause() {
        if (MainActivity.backgroundAudioActive) {
            return;
        }
        super.onPause();
    }

    @Override
    public void pauseTimers() {
        if (MainActivity.backgroundAudioActive) {
            return;
        }
        super.pauseTimers();
    }
}
