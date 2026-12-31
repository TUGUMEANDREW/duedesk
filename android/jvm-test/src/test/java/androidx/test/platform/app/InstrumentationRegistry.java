package androidx.test.platform.app;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public final class InstrumentationRegistry {
    private static android.app.Instrumentation one;

    private InstrumentationRegistry() {
    }

    public static void registerInstance(android.app.Instrumentation it, android.os.Bundle args) {
        one = it;
    }

    public static android.app.Instrumentation getInstrumentation() {
        return one;
    }
}
