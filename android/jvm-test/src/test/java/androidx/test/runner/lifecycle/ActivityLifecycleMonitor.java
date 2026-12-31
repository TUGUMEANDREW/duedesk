package androidx.test.runner.lifecycle;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public interface ActivityLifecycleMonitor {
    java.util.Collection<android.app.Activity> getActivitiesInStage(Stage stage);
}
