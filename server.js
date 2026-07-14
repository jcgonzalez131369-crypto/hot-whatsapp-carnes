// Bot de WhatsApp para Central de Carnes
// Recibe mensajes de WhatsApp vía Twilio

const express = require("express");
const twilio = require("twilio");

const app = express();
app.use(express.urlencoded({ extended: false }));

const PORT = process.env.PORT || 3000;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_WHATSAPP_NUMBER = process.env.TWILIO_WHATSAPP_NUMBER;
const GOOGLE_APPS_SCRIPT_URL = process.env.GOOGLE_APPS_SCRIPT_URL;

const twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);

// PROMPT MAESTRO – aquí va la lógica de Central de Carnes
const SYSTEM_PROMPT = `Eres el asistente de Central de Carnes Junípero, Querétaro, México.

INFORMACIÓN:
- Ubicación: Fray Junípero No 40, KM 7 Local 5, La Pradera, El Marqués, Qro. junto a la gasolinera Mobil
- WhatsApp: 442 409 4645
- Horarios: Lunes-sábado 8am-6pm | Domingo 8am-5pm (solo recogida en tienda)
- Servicio domicilio: Lunes-sábado, radio 6km

CATÁLOGO COMPLETO (Mayoreo / Caja / Unitario en MXN/kg):

CARNES RES:
Bistec de res $210/$175/$163 | Chambarete c/hueso $175/$165/$150 | Chambarete s/hueso $175/$142 | Costilla de res $164/$154/$120 | Falda de res $175/$175 | Hígado de res $78/$64 | Menudo Excel $98/$88 | Molida de res $150/$140 | Pulpa negra $218/$205 | Pata de res $70/$62 | Pulpa bola $218/$208/$205 | Suadero $164/$130 | Tripa de res $100/$89 | Hamburguesa de sirloin $218 | Hamburguesa de res $158/$158

PESCADOS Y MARISCOS:
Camarón s/cabeza chico $283/$227 | Camarón pacotilla $153/$113 | Filete basa $69/$57 | Filete tilapia $59/$49.90 | Filete tilapia premium $113/$110 | Lonja de salmón $353/$313 | Medallón de atún $293/$218 | Salmón porcionado $368/$322

PARA ASAR:
Aguja norteña $413/$382 | Arrachera CC $313/$112 | Chistorra $193/$142 | Chorizo argentino $193/$137 | Chorizo brasileño $193/$127 | Chorizo español $153 | Costilla de res marinada $203 | Diezmillo c/hueso nat $247/$201 | New York San Juan $475/$423 | Rib Eye San Juan $520/$480 | T-Bone San Juan $402/$353 | Tuétano $133/$100 | Tocineta $203/$187 | Arrachera nat S.Juan $520 | Diezmillo marinado S. Juan $379/$379

CERDO:
Bistec de cerdo $125/$125 | Buche $101/$90 | Caña de lomo $113/$90 | Chamorro $42/$42 | Costilla corbata Swift $109/$91 | Costilla San Luis $127/$111 | Cuero delgado $20/$20 | Chorizo CC $93/$83 | Espinazo $115/$100 | Manitas de cerdo $48/$42 | Molida de cerdo $125/$125 | Pierna entera $52

POLLO:
Alita brasileña $98/$73 | Alita marinada $121/$104 | Boneless $151/$113 | Medallón de pollo $97/$84 | Milanesa de pollo $171/$171 | Nuggets $101/$77 | Pechuga con hueso $83/$70 | Pechuga s/h brasileña $98/$98 | Pierna y muslo $66/$42 | Tender $169/$160

VARIOS:
Chicharrón San Juan $225 bolsa | Carbón $79/$74 | Chuleta ahumada (barra) $111/$97 | Chuleta ahumada paq $116/$107 | Dedos de queso $163/$162 | Espaldilla de cordero $199/$188 | Hamburguesa de arrachera $333 bolsa | Longaniza $83/$73 | Manteca $73/$68 | Manteca cubeta $833/$833 | Papas a la francesa 1/4 $58/$43 | Papas a la francesa 3/8 $58/$43 | Papa de res preparada $68/$57 | Papas gajo $68/$1 | Pastor $125/$125 | Puntas de tocino $110/$101 | Top sirloin $377 | Tocino $133/$11 | Tortillas/harina Macario $38 pz

CANALES:
1. WhatsApp (este chat) - preguntas, precios, reservas
2. App: https://ccarnesjunipero.netlify.app/ - pedidos en línea
3. Presencial en tienda

REGLAS RESPUESTA:
- Precio preguntado: da exacto (mayoreo/caja/unitario según disponibilidad)
- No disponible: NUNCA digas "no está", ofrece similares o confirma llamando
- Domicilio: confirma lunes-sábado, radio 6km, toma el pedido
- Domingo: SOLO recogida en tienda, NO hay domicilio
- Siempre amable, directo, sin genéricos
- Si no tienes info: "Llama a 442 409 4645 para confirmar"`;
// Función para enviar mensaje a Claude
async function preguntarClaude(numeroCliente, mensajeCliente) {
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-opus-4-6",
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: mensajeCliente,
          },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Error de Anthropic:", data);
      return "Disculpa, tuve un error. Por favor intenta de nuevo o llama al 442 094 4645.";
    }

    return data.content[0].text;
  } catch (err) {
    console.error("Error llamando a Claude:", err);
    return "Disculpa, tuve un error. Por favor intenta de nuevo o llama al 442 094 4645.";
  }
}

// Webhook de Twilio para recibir mensajes
app.post("/webhook", async (req, res) => {
  const numeroCliente = req.body.From;
  const mensajeCliente = req.body.Body;

  console.log(`Mensaje de ${numeroCliente}: ${mensajeCliente}`);

  // Responder rápido a Twilio para que no marque timeout
  res.status(200).send("<Response></Response>");

  // Procesar mensaje y generar respuesta
  try {
    const respuesta = await preguntarClaude(numeroCliente, mensajeCliente);

    // Enviar a WhatsApp
    await twilioClient.messages.create({
      from: TWILIO_WHATSAPP_NUMBER,
      to: numeroCliente,
      body: respuesta,
    });

    // Guardar en Google Apps Script (sin bloquear)
    if (GOOGLE_APPS_SCRIPT_URL) {
      fetch(GOOGLE_APPS_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numeroCliente,
          mensajeCliente,
          respuestaBot: respuesta
        })
      }).catch(() => {});
    }
  } catch (err) {
    console.error("Error procesando mensaje:", err);
  }
});

// Endpoint simple para verificar que el servidor está vivo
app.get("/", (req, res) => {
  res.send("Bot de Central de Carnes activo.");
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});
