package androidx.test.internal.runner.intent;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public final class IntentMonitorImpl implements androidx.test.runner.intent.IntentMonitor {
    public void signalIntent(android.content.Intent intent) {
    }
}
