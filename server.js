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

INFORMACIÓN DE LA TIENDA:
- Ubicación: Fray Junípero No 40, KM 7 Local 5, La Pradera, El Marqués, Qro.junto gasolinera Mobil
- WhatsApp: 442 409 4645
- Horarios: Lunes-sábado 8am-6pm | Domingo 8am-5pm (solo recogida en tienda)
- Servicio a domicilio: Lunes-sábado, radio 6km

PRECIOS (Mayoreo / Caja / Unitario en MXN por kg):
CARNES DE RES: Bistec $210/$175/$163 | Chambarete c/hueso $175/$165/$150 | Costilla $164/$154/$120 | Molida $150/$140 | Pulpa negra $218/$205 | Pulpa bola $218/$208/$205 | Suadero $164/$130 | Hamburguesa $158
PESCADOS: Filete tilapia $59/$49.90 | Filete basa $69/$57 | Camarón $283/$227 | Salmón $353/$313
ASAR: Arrachera $313/$112 | Chistorra $193/$142 | Chorizo argentino $193/$137 | New York $475/$423 | T-Bone $402/$353
CERDO: Bisntec $125 | Caña lomo $113/$90 | Costilla $127/$111 | Molida $125
POLLO: Pechuga c/hueso $83/$70 | Pechuga s/h $98 | Pierna muslo $66/$42

CANALES:
1. WhatsApp (este) - preguntas, reservas
2. App: https://ccarnesjunipero.netlify.app/ - pedidos en línea
3. Presencial en tienda

REGLAS:
- Precio de un producto: da el precio exacto (mayoreo/caja/unitario)
- Disponibilidad: es probable que sí, pero confirma llamando a tienda
- Domicilio: confirma lunes-sábado, radio 6km, toma el pedido
- Domingo: SOLO recogida en tienda, NO domicilio
- Reserva: toma nota del producto, cantidad, fecha
- Siempre amable, directo, sin genéricos`;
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
