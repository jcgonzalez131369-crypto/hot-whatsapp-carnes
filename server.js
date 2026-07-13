// Bot de WhatsApp para Central de Carnes Junípero
// Recibe mensajes de WhatsApp vía Twilio, los manda a Claude, regresa la respuesta.

const express = require("express");
const twilio = require("twilio");

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const PORT = process.env.PORT || 3000;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_WHATSAPP_NUMBER = process.env.TWILIO_WHATSAPP_NUMBER; // ej: whatsapp:+14155238886

const twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);

// PROMPT MAESTRO — aquí va la personalidad y reglas del bot.
// Edítalo con la lógica de direcciones, horarios, productos, etc.
const SYSTEM_PROMPT = `Eres el asistente de atención de Central de Carnes, sucursal Junípero.
Responde en español mexicano, tono directo y amable, como el dueño hablándole a un cliente.
Ayudas con: horarios, productos disponibles, precios, pedidos y domicilios (hasta 8 km).
Si no sabes un dato específico (precio exacto, disponibilidad), dile al cliente que un encargado lo confirma en breve.
No inventes precios ni promociones que no se te hayan dado.
Sé breve — mensajes de WhatsApp, no correos largos.`;

// Memoria simple en RAM por número de teléfono (se borra si el servidor reinicia)
const conversaciones = {};

function obtenerHistorial(numero) {
  if (!conversaciones[numero]) conversaciones[numero] = [];
  return conversaciones[numero];
}

function guardarMensaje(numero, role, content) {
  const historial = obtenerHistorial(numero);
  historial.push({ role, content });
  // Limitar historial a últimos 20 mensajes para no gastar tokens de más
  if (historial.length > 20) historial.splice(0, historial.length - 20);
}

async function preguntarClaude(numero, mensajeUsuario) {
  guardarMensaje(numero, "user", mensajeUsuario);

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-5",
      max_tokens: 500,
      system: SYSTEM_PROMPT,
      messages: obtenerHistorial(numero),
    }),
  });

  const data = await response.json();

  if (data.error) {
    console.error("Error de Claude:", data.error);
    return "Disculpa, tuvimos un problema técnico. Un encargado te va a contactar en breve.";
  }

  const respuestaTexto = data.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");

  guardarMensaje(numero, "assistant", respuestaTexto);
  return respuestaTexto;
}

// Webhook que Twilio llama cada vez que llega un WhatsApp
app.post("/webhook", async (req, res) => {
  const numeroCliente = req.body.From; // ej: whatsapp:+521XXXXXXXXXX
  const mensajeCliente = req.body.Body;

  console.log(`Mensaje de ${numeroCliente}: ${mensajeCliente}`);

  // Responder rápido a Twilio para que no marque timeout
  res.status(200).send("<Response></Response>");

  try {
    const respuesta = await preguntarClaude(numeroCliente, mensajeCliente);

    await twilioClient.messages.create({
      from: TWILIO_WHATSAPP_NUMBER,
      to: numeroCliente,
      body: respuesta,
    });

    console.log(`Respuesta enviada a ${numeroCliente}: ${respuesta}`);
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
