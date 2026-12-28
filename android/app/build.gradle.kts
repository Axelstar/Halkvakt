plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
// Firebase's configuration (DECISIONS #941): google-services.json is written from the secret GOOGLE_SERVICES_JSON when the app is
// built (android.yml) and is never in the repo. Without the file the app is built without it, and gets no notifications from the server.
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")
android {
    namespace = "se.halkvakt.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "se.halkvakt.app"
        minSdk = 26; targetSdk = 36
        // Femma åtta (4), DECISIONS #377: i takt med iOS FÖRE första Play-uppladdningen, som låser versionCode-spåret.
        versionCode = 110; versionName = "0.4.8"   // 28/12: sidan Start säger till när självstarten inte blev på (#1198), självstartens första vecka räknas (#1193), resans långa steg (kort #731), kraschen på Android 10 och äldre (kort #732); sist före bygget; 0.4.7 (109) 25/12: självstartens väg från notisen och notisen en gång till (#1184), notisen räknas (#1185); sist före bygget; 0.4.6 (108) 20/12: brytarna (#1168), vilan (#1169), textfelen (#1170), startringen på (#1166); 0.4.5 (107) 19/12: notisen om självstarten, Alltid före start, Kör du? bort (#1164), räknarens självstart och vila (#1165, #1167), introduktionen som fortsätter (#1162), Bluetooth-stoppet (#1161); sist före bygget; 0.4.4 (101): 12/12: notisflödet, rutan och notisen som hålls under körning (#1116); 10/12 kväll: röstens egen volym, panelen kvar tills släppt (#1100); 10/12 eftermiddag: Förvarningens nya text (PR #2196); 10/12 natt: låg volym på startsidan och vid varningen (#1097);  volymvarningen (#1071), reglaget och panelen Rösten (#1092, #1095), introduktionens steg i räknaren (#1081); sist före bygget
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // Google Maps-nyckeln (DECISIONS #941): läses ur hemligheten GOOGLE_MAPS_KEY vid bygget och står aldrig i repot. Den är
        // låst i Google Cloud till appens paket, signeringsnycklarna och tre tjänster. Utan hemligheten byggs appen med en tom
        // nyckel, och Planera resa får då inga svar.
        buildConfigField("String", "GOOGLE_MAPS_KEY", "\"${System.getenv("GOOGLE_MAPS_KEY") ?: ""}\"")
        manifestPlaceholders["GOOGLE_MAPS_KEY"] = System.getenv("GOOGLE_MAPS_KEY") ?: ""   // kartan läser den ur manifestet
    }
    // Orterna och kommunerna (Sverigedata.kt) och flygbanorna (GuardService.kt) läggs i appen ur data/, så att det finns en kopia.
    sourceSets.getByName("main") {
        assets.srcDir(rootProject.file("../data/sverige"))
        assets.srcDir(rootProject.file("../data/kommuner"))
        assets.srcDir(rootProject.file("../data/flygplatser"))
    }
    sourceSets.getByName("androidTest") {
        // Replays the SAME frozen fixture as the TS and Kotlin JVM suites — one truth.
        assets.srcDir(rootProject.file("../engine/fixtures"))
        assets.srcDir(rootProject.file("../engine/vectors"))
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    signingConfigs {
        create("upload") {
            val ksPath = System.getenv("HV_KEYSTORE_PATH")
            if (ksPath != null) {
                storeFile = file(ksPath)
                storePassword = System.getenv("HV_KEYSTORE_PASS")
                keyAlias = "halkvakt"
                keyPassword = System.getenv("HV_KEYSTORE_PASS")
            }
        }
    }
    buildTypes {
        // Platsdelningen (Platsdelning.kt): only a build where this is true asks about the kommun, and only a release build
        // sends it. Since 4/12 (Axel 19.30, DECISIONS #1053) the question is on in the public release: a release build has it
        // true unless it is made with -Phalkvakt.platsdelning=false. The debug build asks and shows the screens, and sends nothing.
        debug { buildConfigField("boolean", "PLATSDELNING_TILLATEN", "true") }
        release {
            buildConfigField("boolean", "PLATSDELNING_TILLATEN", (project.findProperty("halkvakt.platsdelning") != "false").toString())
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (System.getenv("HV_KEYSTORE_PATH") != null) signingConfig = signingConfigs.getByName("upload")
        }
    }
    buildFeatures { compose = true; buildConfig = true }
    composeOptions { kotlinCompilerExtensionVersion = "1.5.14" }
}
dependencies {
    implementation(project(":engine"))
    implementation("com.google.android.gms:play-services-location:21.3.0")
    // DECISIONS #1167: PackageManagerCompat.getUnusedAppRestrictionsStatus returns a ListenableFuture (the interface only, no Guava)
    implementation("com.google.guava:listenablefuture:1.0")
    implementation("com.google.android.play:app-update:2.1.0")   // Google Plays uppdateringsfråga (DECISIONS #998), gratis
    // Kommunvarningen från servern (Kommunnotis.kt; DECISIONS #941, #978). Bara meddelandetjänsten: inget Analytics. Gratis.
    implementation(platform("com.google.firebase:firebase-bom:33.5.1"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("com.google.android.gms:play-services-maps:19.0.0")   // kartan på Planerad resa (kort #659, DECISIONS #941)
    implementation(platform("androidx.compose:compose-bom:2024.06.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.9.2")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.4")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.4")
    implementation("androidx.datastore:datastore-preferences:1.1.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
    testImplementation(kotlin("test"))
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")   // läsarkontraktet (#289): riktig org.json i JVM-testerna, som :engine
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test:core-ktx:1.6.1")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
}
