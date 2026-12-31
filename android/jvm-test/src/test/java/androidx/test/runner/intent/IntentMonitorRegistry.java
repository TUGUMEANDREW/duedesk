package androidx.test.runner.intent;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public final class IntentMonitorRegistry {
    private static IntentMonitor one;

    private IntentMonitorRegistry() {
    }

    public static void registerInstance(IntentMonitor it) {
        one = it;
    }

    public static IntentMonitor getInstance() {
        return one;
    }
}
