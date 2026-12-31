package androidx.test.runner.lifecycle;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public final class ApplicationLifecycleMonitorRegistry {
    private static ApplicationLifecycleMonitor one;

    private ApplicationLifecycleMonitorRegistry() {
    }

    public static void registerInstance(ApplicationLifecycleMonitor it) {
        one = it;
    }

    public static ApplicationLifecycleMonitor getInstance() {
        return one;
    }
}
