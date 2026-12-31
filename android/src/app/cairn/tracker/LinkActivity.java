package app.cairn.tracker;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/**
 * The door for a link from outside: the button "Link the app on this phone" of a DueDesk inside Claude (duedesk://link?u=...).
 * It shows nothing itself. It hands the text to the one MainActivity, which asks before it uses it.
 */
public class LinkActivity extends Activity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        String text = null;
        try {
            Uri u = getIntent().getData();
            if (u != null && "duedesk".equals(u.getScheme()) && "link".equals(u.getHost())) {
                text = u.getQueryParameter("u");
            }
        } catch (Exception e) {
            text = null;
        }
        Intent go = new Intent(this, MainActivity.class);
        go.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (text != null) {
            go.putExtra(MainActivity.LINK, text.length() > 2000 ? text.substring(0, 2000) : text);
        }
        startActivity(go);
        finish();
    }
}
