package androidx.test.internal.runner.lifecycle;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public final class ApplicationLifecycleMonitorImpl implements androidx.test.runner.lifecycle.ApplicationLifecycleMonitor {
    public void signalLifecycleChange(android.app.Application app, androidx.test.runner.lifecycle.ApplicationStage stage) {
    }
}
