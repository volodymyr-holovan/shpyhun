package com.volodymyrholovan.shpyhun;

/** The app from GitHub Releases: it looks there for its own new versions. */
final class Store {
    private Store() {}

    static void register(MainActivity activity) {
        activity.registerPlugin(UpdaterPlugin.class);
    }
}
