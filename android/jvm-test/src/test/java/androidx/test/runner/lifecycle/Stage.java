package androidx.test.runner.lifecycle;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public enum Stage { PRE_ON_CREATE, CREATED, STARTED, RESUMED, PAUSED, STOPPED, RESTARTED, DESTROYED }
