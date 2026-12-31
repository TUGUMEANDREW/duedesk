package androidx.test.internal.runner.lifecycle;

import android.app.Activity;

import androidx.test.runner.lifecycle.Stage;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.WeakHashMap;

/** A stand-in with only what Robolectric calls. The real androidx.test library is offered by Google's own repository alone. */
public final class ActivityLifecycleMonitorImpl implements androidx.test.runner.lifecycle.ActivityLifecycleMonitor {
    private final Map<Activity, Stage> now = new WeakHashMap<Activity, Stage>();

    public void signalLifecycleChange(Stage stage, Activity activity) {
        now.put(activity, stage);
    }

    @Override
    public Collection<Activity> getActivitiesInStage(Stage stage) {
        List<Activity> out = new ArrayList<Activity>();
        for (Map.Entry<Activity, Stage> e : now.entrySet()) {
            if (e.getValue() == stage) {
                out.add(e.getKey());
            }
        }
        return out;
    }
}
