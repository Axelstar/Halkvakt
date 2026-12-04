// Vägtjänstens frågor (kort #659): vad appen skickar till Google när föraren söker. Sökningen bär ingen plats, och ruttfrågan
// ber inte om trafik (det dyrare slaget) och inte om något utöver det fältmasken säger.
package se.halkvakt.app

import org.json.JSONObject
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class VagtjanstTest {
    @Test fun sokningenSkickarBaraOrdenOchSverige() {
        val f = JSONObject(Vagtjanst.forslagsfraga("Provgatan 1"))
        assertEquals(setOf("input", "languageCode", "regionCode", "includedRegionCodes", "locationBias"), f.keySet())
        assertEquals("sv", f.getString("languageCode"))
        // The bias is the fixed rectangle over Sweden, never a point from the phone
        val r = f.getJSONObject("locationBias").getJSONObject("rectangle")
        assertEquals(55.0, r.getJSONObject("low").getDouble("latitude")); assertEquals(24.2, r.getJSONObject("high").getDouble("longitude"))
        assertFalse(f.getJSONObject("locationBias").has("circle"))
        assertEquals("Provgatan 1", f.getString("input"))
        assertEquals("se", f.getJSONArray("includedRegionCodes").getString(0))
    }

    // Malin 4/12: on iPhone "Åre" gave only "Are…". Android sends the letters as typed, in UTF-8, and does not fold å, ä, ö.
    @Test fun sokningenBehallerAAO() {
        for (ord in listOf("Åre", "Älvsbyn", "Örebro", "Ängelholm")) {
            val kropp = Vagtjanst.forslagsfraga(ord)
            assertEquals(ord, JSONObject(String(kropp.toByteArray(), Charsets.UTF_8)).getString("input"))
            assertTrue(kropp.contains(ord))
        }
    }

    @Test fun ruttfraganBarPlatsenMaletOchIngenTrafik() {
        val f = JSONObject(Vagtjanst.vagfraga(13.0, 55.6, "id-1", tat = true))
        val fran = f.getJSONObject("origin").getJSONObject("location").getJSONObject("latLng")
        assertEquals(55.6, fran.getDouble("latitude")); assertEquals(13.0, fran.getDouble("longitude"))
        assertEquals("id-1", f.getJSONObject("destination").getString("placeId"))
        assertEquals("DRIVE", f.getString("travelMode"))
        assertEquals("TRAFFIC_UNAWARE", f.getString("routingPreference"))
        assertEquals("HIGH_QUALITY", f.getString("polylineQuality"))
        assertFalse(JSONObject(Vagtjanst.vagfraga(13.0, 55.6, "id-1", tat = false)).has("polylineQuality"))
        assertTrue(f.keySet().none { it in setOf("departureTime", "extraComputations", "intermediates") })
    }

    @Test fun vagenHemBarAdressenSomTextIStalletForPlatsensId() {
        // DECISIONS #986: en sparad resa åt båda hållen, öppnad vid målet. Allt annat i frågan är som för ett valt förslag.
        val hem = JSONObject(Vagtjanst.vagfraga(13.0, 55.6, "Provgatan 1, Lund", tat = true, adress = true))
        assertEquals(setOf("address"), hem.getJSONObject("destination").keySet())
        assertEquals("Provgatan 1, Lund", hem.getJSONObject("destination").getString("address"))
        assertEquals(JSONObject(Vagtjanst.vagfraga(13.0, 55.6, "id-1", tat = true)).keySet(), hem.keySet())
    }
}
