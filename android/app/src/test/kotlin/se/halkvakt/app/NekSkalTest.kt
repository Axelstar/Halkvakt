package se.halkvakt.app

import org.junit.Assert.assertEquals
import org.junit.Test

/** DECISIONS #1165: Androids skäl till ett nej. Undantaget för bakgrundsstarten finns bara på en telefon (API 31+). */
class NekSkalTest {
    @Test fun securityIsTheLocation() = assertEquals("plats", AutostartManager.nekSkalUtanSdk(SecurityException("location")))
    @Test fun anythingElseIsAnnat() = assertEquals("annat", AutostartManager.nekSkalUtanSdk(IllegalStateException("x")))
}
