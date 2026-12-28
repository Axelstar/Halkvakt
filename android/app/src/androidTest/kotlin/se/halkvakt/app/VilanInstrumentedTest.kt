package se.halkvakt.app

import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertNotNull
import org.junit.Test
import org.junit.runner.RunWith

/** 28/12: the question about the app's sleep goes out with the app's own context, also when a page asks. With the page's context the
 *  app died on Android 10 and older when the page was rebuilt before Google Play had answered (kort #732). */
@RunWith(AndroidJUnit4::class)
class VilanInstrumentedTest {
    @Test
    fun askedWithTheAppsContextNeverThePages() {
        val app = ApplicationProvider.getApplicationContext<Context>()
        val page = object : ContextWrapper(app) {
            override fun getApplicationContext(): Context = app
            override fun getPackageManager(): PackageManager = error("asked with the page's context")
        }
        assertNotNull(Vilan.status(page))   // the page's context throws, and status() turns that into null
    }
}
