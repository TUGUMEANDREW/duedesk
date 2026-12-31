package androidx.test.runner.intent;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public interface IntentStubber {
    android.app.Instrumentation.ActivityResult getActivityResultForIntent(android.content.Intent intent);
}
