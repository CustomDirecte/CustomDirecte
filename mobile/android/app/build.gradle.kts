plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Le numéro de l'application suit celui de l'extension.
val manifeste = groovy.json.JsonSlurper().parse(file("../../../src/manifest.json")) as Map<*, *>
val numero = manifeste["version"] as String
// `-Pdemo` : la version démo, à installer à côté de l'autre, avec le mode démo de l'extension toujours actif.
val demo = providers.gradleProperty("demo").isPresent

android {
    namespace = "io.github.customdirecte.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.customdirecte.app"
        minSdk = 26
        targetSdk = 36
        versionCode = numero.split(".").fold(0) { n, partie -> n * 100 + partie.toInt() }
        versionName = numero
        manifestPlaceholders["nom"] = if (demo) "CustomDirecte démo" else "@string/app_name"
        if (demo) {
            applicationIdSuffix = ".demo"
            versionNameSuffix = "-demo"
        }
    }
    buildTypes {
        // Signée avec la clé de débogage de la machine qui compile : à installer à la main, pas pour une boutique.
        release { signingConfig = signingConfigs.getByName("debug") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { compose = true }
}

// Le code injecté : celui de l'extension (écrans de téléphone de src/mobile compris), plus mobile/web.
val construireWeb = tasks.register<Exec>("construireWeb") {
    workingDir = rootDir
    commandLine(listOfNotNull("node", "../outils/construire-web.cjs", "--demo".takeIf { demo }, "--vers", "app/src/main/assets/customdirecte.js"))
}
tasks.named("preBuild") { dependsOn(construireWeb) }

dependencies {
    implementation("androidx.activity:activity-ktx:1.13.1")
    implementation("androidx.core:core:1.18.0")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.glance:glance-appwidget:1.2.0")
    implementation("androidx.work:work-runtime:2.12.0")
    implementation("com.google.android.gms:play-services-wearable:20.0.1")
    // La bibliothèque ci-dessus tire une version de Fragment trop ancienne pour les demandes de permission.
    constraints { implementation("androidx.fragment:fragment:1.8.9") }

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")
}
