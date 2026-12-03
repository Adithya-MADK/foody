import com.android.build.api.dsl.LibraryExtension

allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)
}
// Keep native plugin compilation aligned with Flutter's requested ABI set.
// This also avoids compiling unrelated architectures for a single-ABI APK.
val requestedAbis = providers.gradleProperty("target-platform").orNull
    ?.split(",")?.mapNotNull { platform ->
        mapOf("android-arm" to "armeabi-v7a", "android-arm64" to "arm64-v8a", "android-x64" to "x86_64")[platform]
    }.orEmpty()
subprojects {
    if (requestedAbis.isNotEmpty()) {
        plugins.withId("com.android.library") {
            extensions.configure<LibraryExtension> {
                defaultConfig.ndk.abiFilters.addAll(requestedAbis)
            }
        }
    }
    project.evaluationDependsOn(":app")
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
