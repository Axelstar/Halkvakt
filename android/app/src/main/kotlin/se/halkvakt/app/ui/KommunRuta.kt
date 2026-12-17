// RUTAN (notisflödet, DECISIONS #1116): det som öppnas när föraren trycker på en kommunnotis. Notisens rubrik och text och två
// rader från servern: varför notisen kom och vad som händer sen, så att föraren kan skilja tystnad från inget nytt. Som iPhone.
package se.halkvakt.app.ui

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import se.halkvakt.app.Kommunnotis
import se.halkvakt.app.Ord

@Composable
fun KommunRuta(ruta: Kommunnotis.Ruta, stang: () -> Unit) {
    AlertDialog(
        onDismissRequest = stang,
        title = { Text(ruta.rubrik) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text(ruta.text, color = Brand.text2)
                ruta.varfor?.let { Stycke("Varför du fick den", it) }
                ruta.sen?.let { Stycke("Vad händer sen", it) }
                Row(Modifier.padding(top = 18.dp).fillMaxWidth().border(1.dp, Brand.yellow, RoundedCornerShape(14.dp)).padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Mark(17.dp)
                    Text(Ord.RUTA_IGANG, color = Brand.text, fontSize = 15.sp)
                }
            }
        },
        confirmButton = { TextButton(stang) { Text("Okej", color = Brand.yellow) } },
        containerColor = Brand.panel, titleContentColor = Brand.text,
    )
}

@Composable
private fun Stycke(rubrik: String, text: String) {
    Text(rubrik.uppercase(), color = Brand.dim, fontSize = 11.sp, modifier = Modifier.padding(top = 18.dp, bottom = 4.dp))
    Text(text, color = Brand.text2)
}
