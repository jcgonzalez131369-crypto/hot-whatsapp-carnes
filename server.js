// Bot de WhatsApp para Central de Carnes
// Recibe mensajes de WhatsApp vía Twilio

const express = require("express");
const twilio = require("twilio");
const fetch = require("node-fetch");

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

Información de la tienda:
- Ubicación: Fray Junípero No 40, KM 7 Local 5, Querétaro
- Teléfono: 442 094 4645
- Horarios: Abierto lunes a sábado
- Servicio a domicilio: Lunes a sábado, en un radio de 6 km alrededor de la sucursal Junípero

Productos principales:
- Carnes frescas (bistec, arrachera, filete, etc.)
- Productos ahumados y marinados
- Pollo, pescado y mariscos
- Embutidos

Canales de compra:
1. WhatsApp (este chat)
2. App: https://ccarnesjunipero.netlify.app/
3. Presencialmente en tienda

Instrucciones:
- Si preguntan por disponibilidad de un producto: Ofrece consultar en tienda o dejar reserva
- Si preguntan por precios: Sé honesto, ofrece llamar directamente si no tienes info actualizada
- Si piden a domicilio: Confirma que es lunes a sábado, radio 6 km, y ofrece tomar el pedido
- Si preguntan sobre domingo: NO hay servicio a domicilio (solo recogida en tienda si hay personal)
- Sé amable, directo, y siempre ofrece alternativas
- No inventes precios ni productos que no conozcas`;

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
