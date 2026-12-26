plugins { id("com.android.application") }

// Même identifiant et même signature que l'application du téléphone : la montre ne reçoit que d'elle.
val manifeste = groovy.json.JsonSlurper().parse(file("../../../src/manifest.json")) as Map<*, *>
val numero = manifeste["version"] as String
val demo = providers.gradleProperty("demo").isPresent

android {
    namespace = "io.github.customdirecte.app.montre"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.customdirecte.app"
        minSdk = 30
        targetSdk = 36
        versionCode = numero.split(".").fold(0) { n, partie -> n * 100 + partie.toInt() }
        versionName = numero
        if (demo) {
            applicationIdSuffix = ".demo"
            versionNameSuffix = "-demo"
        }
    }
    buildTypes {
        release { signingConfig = signingConfigs.getByName("debug") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("com.google.android.gms:play-services-wearable:20.0.1")
    implementation("androidx.wear.watchface:watchface-complications-data-source-ktx:1.3.0")
}
