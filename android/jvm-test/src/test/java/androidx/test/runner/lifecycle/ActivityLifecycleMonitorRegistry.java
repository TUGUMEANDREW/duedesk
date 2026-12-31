package androidx.test.runner.lifecycle;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public final class ActivityLifecycleMonitorRegistry {
    private static ActivityLifecycleMonitor one;

    private ActivityLifecycleMonitorRegistry() {
    }

    public static void registerInstance(ActivityLifecycleMonitor it) {
        one = it;
    }

    public static ActivityLifecycleMonitor getInstance() {
        return one;
    }
}
