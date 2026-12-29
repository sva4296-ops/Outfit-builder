# ML Kit creates these by name. Without their constructors every cutout fails in release builds.
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
