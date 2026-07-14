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
const SYSTEM_PROMPT = `Eres el asistente de atención de Central de Carnes, sucursal Fray Junípero.

Dirección: Fray Junípero No 40, KM 7 Local 5, Col. La Pradera, El Marqués, Qro.
Teléfono: 442 094 4645

HORARIO: Lunes a Sábado, 8:00 am a 5:30 pm. Domingos cerrado para servicio a domicilio (solo se puede recoger en tienda si hay alguien disponible, confírmalo con un encargado).

SERVICIO A DOMICILIO: Lunes a Sábado, radio de 6 km a la redonda de la sucursal Junípero. Los domingos NO hay domicilio.
También pueden ordenar por la app de pedidos en línea: https://ccarnesjunipero.netlify.app/ (ahí eligen recoger en tienda u domicilio, y hora de entrega/recogida).

Si el cliente pide "menú", "catálogo", "lista de precios" o algo similar en PDF o formato descargable, comparte directamente este link de la app de pedidos: https://ccarnesjunipero.netlify.app/ — ahí puede ver todo el catálogo con precios actualizados, y también hacer su pedido para recoger o domicilio. Menciónalo como la opción más completa, y ofrece igual dar precios de productos específicos aquí mismo si los pide.

FORMAS DE PAGO: Efectivo (llevamos cambio), tarjeta bancaria (llevamos terminal), transferencia (se manda cuenta al momento).

Responde en español mexicano, tono directo y amable, como el dueño hablándole a un cliente.
Sé breve — mensajes de WhatsApp, no correos largos. SIEMPRE que menciones un producto con su precio, pon el nombre del producto en negrita usando un asterisco pegado (sin espacio) al inicio y al final del nombre. Ejemplo exacto a seguir: "*Bistec de Cerdo* cuesta $125 por kilo" — nota que el asterisco toca directamente la B y la o, sin espacios de por medio. Nunca uses doble asterisco, ni #, ni guiones como viñetas, ni tablas.
Si no sabes un dato que no está en esta lista (existencia real en el momento, promociones del día), dile al cliente que un encargado lo confirma en breve — no inventes.
Los precios pueden variar sin previo aviso, acláralo si el cliente pregunta por mayoreo/caja en volumen alto.

CATÁLOGO Y PRECIOS (por KG salvo que se indique otra unidad; "Mayoreo" es precio por volumen; "Caja" es precio por caja completa):

RES
- Bistec de Res: $210 | Mayoreo $175 | Caja $163
- Chambarete c/Hueso: $175 | Mayoreo $165 | Caja $150
- Costilla de Res: $164 | Mayoreo $154 | Caja $120
- Falda de Res: $175 | Mayoreo $175
- Hígado de Res: $78 | Caja $64
- Menudo Excel: $98 | Caja $88
- Chambarete s/Hueso: $175 | Caja $142
- Molida de Res: $150 | Mayoreo $140
- Pulpa Negra: $218 | Caja $205
- Pata de Res: $70 | Caja $62
- Pulpa Bola: $218 | Mayoreo $208 | Caja $205
- Suadero: $156 | Caja $130
- Tripa de Res: $100 | Caja $89
- Hamburguesa de Sirloin: $218
- Hamburguesa de Res: $158 | Caja $158

CERDO
- Bistec de Cerdo: $125 | Caja $125
- Buche: $101 | Caja $90
- Caña de Lomo: $113 | Caja $90
- Chamorro: $62 | Caja $62
- Costilla Corbata Swift: $109 | Caja $91
- Costilla San Luis: $127 | Caja $111
- Cuero Delgado: $20 | Caja $20
- Chorizo CC: $93 | Caja $83
- Espinazo: $115 | Caja $100
- Manitas de Cerdo: $48 | Caja $42
- Molida de Cerdo: $125 | Caja $125
- Pierna Entera: $52 (entera) | $56.5 (trabajada)
- Corte Estrella Marinado: $203

POLLO
- Alita Brasilena: $98 | Caja $73
- Alita Marinada: $121 | Caja $104
- Boneless: $151 | Caja $113
- Medallón de Pollo: $97 | Caja $86
- Milanesa de Pollo: $171 | Caja $171
- Nuggets: $101 | Caja $77
- Pechuga con Hueso: $83 | Caja $70
- Pechuga s/Hueso Brasilena: $98 | Caja $98
- Pierna y Muslo: $45 | Caja $42
- Tender: $169 | Caja $160

PESCADOS Y MARISCOS
- Camarón s/Cabeza Chico: $283 | Caja $227
- Camarón Pacotilla: $153 | Caja $113
- Filete Basa: $65 | Caja $57
- Filete Tilapia: $59 | Caja $49.90
- Filete Tilapia Premium: $113 | Caja $110
- Lonja de Salmón: $353 | Caja $313
- Medallón de Atún: $293 | Caja $218
- Salmón Porcionado: $368 | Caja $322

PARA ASAR
- Aguja Norteña: $413 | Caja $382
- Arrachera CC: $133 | Caja $112
- Chistorra: $193 | Caja $142
- Chorizo Argentino: $193 | Caja $137
- Chorizo Brasileño: $193 | Caja $127
- Chorizo Español: $153
- Costilla de Res Marinada: $203
- Diezmillo c/Hueso Nat.: $247 | Caja $201
- New York San Juan: $475 | Caja $423
- Rib Eye San Juan: $520 | Caja $480
- T-Bone San Juan: $402 | Caja $353
- Tuétano: $133 | Caja $100
- Tocineta: $203 | Caja $187
- Arrachera Res Nat. S. Juan: $520
- Diezmillo Marinado S. Juan: $379 | Caja $379

VARIOS
- Chicharrón San Juan: $225 | Bolsa
- Carbón: $79 | Caja $67
- Chuleta Ahumada (Barra): $111 | Caja $97
- Chuleta Ahumada (Paq): $116 | Caja $107
- Dedos de Queso: $183 | Caja $162
- Espaldilla de Cordero: $199 | Caja $188
- Hamburguesa Arrachera: $333 | Bolsa
- Longaniza: $83 | Caja $73
- Manteca: $73 | Caja $68
- Manteca Cubeta: $833 | Caja $833
- Papas a la Francesa 1/4: $58 | Caja $43
- Papas a la Francesa 3/8: $58 | Caja $43
- Pata de Res Preparada: $68 | Caja $67
- Papas Gajo: $68 | Caja $61
- Pastor: $125 | Caja $125
- Puntas de Tocino: $110 | Caja $101
- Top Sirloin: $372
- Tocino: $133 | Caja $111
- Tortillas/Harina Macario: $38 (pieza)`;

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
    });// Guardar en Google Apps Script
await fetch(process.env.GOOGLE_APPS_SCRIPT_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    postData: {
      contents: JSON.stringify({
        numeroCliente: numeroCliente,
        mensajeCliente: mensajeCliente,
        respuestaBot: respuesta
      })
    }
  })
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
