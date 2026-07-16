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
async function alertarGerente(numeroCliente, mensajeCliente) {
  try {
    await twilioClient.messages.create({
      from: TWILIO_WHATSAPP_NUMBER,
      to: "whatsapp:+5214424094645",
      body: `🔔 NUEVO PEDIDO\n\nCliente: ${numeroCliente}\nMensaje: ${mensajeCliente}`
    });
    console.log("Alerta gerente enviada");
  } catch (err) {
    console.error("Error alertando gerente:", err);
  }
}
// Respaldo por si falla la lectura de precios desde Google Sheets
const PRECIOS_FALLBACK = `CARNES RES: Bistec de res $163 | Chambarete c/hueso $150 | Chambarete s/hueso $142 | Costilla de res $120 | Falda de res $175 | Hígado de res $64 | Menudo Excel $88 | Molida de res $140 | Pulpa negra $205 | Pata de res $62 | Pulpa bola $205 | Suadero $130 | Tripa de res $89 | Hamburguesa sirloin $218 | Hamburguesa res $158

PESCADOS MARISCOS: Camarón chico $227 | Camarón pacotilla $113 | Filete basa $57 | Filete tilapia $49.90 | Filete tilapia premium $110 | Lonja salmón $313 | Medallón atún $218 | Salmón porcionado $322

ASAR: Aguja norteña $382 | Arrachera CC $112 | Chistorra $142 | Chorizo argentino $137 | Chorizo brasileño $127 | Chorizo español $153 | Costilla marinada $203 | Diezmillo c/hueso $201 | New York $423 | Rib Eye $480 | T-Bone $353 | Tuétano $100 | Tocineta $187 | Arrachera S.Juan $520 | Diezmillo marinado $379

CERDO: Bistec cerdo $125 | Buche $90 | Caña lomo $90 | Chamorro $42 | Costilla corbata $91 | Costilla San Luis $111 | Cuero delgado $20 | Chorizo CC $83 | Espinazo $100 | Manitas $42 | Molida $125 | Pierna entera $52

POLLO: Alita brasileña $73 | Alita marinada $104 | Boneless $113 | Medallón pollo $84 | Milanesa $171 | Nuggets $77 | Pechuga c/hueso $70 | Pechuga s/h $98 | Pierna muslo $42 | Tender $160

VARIOS: Chicharrón $225 bolsa | Carbón $74 | Chuleta ahumada barra $97 | Chuleta paq $107 | Dedos queso $162 | Espaldilla cordero $188 | Hamburguesa arrachera $333 bolsa | Longaniza $73 | Manteca $68 | Manteca cubeta $833 | Papas francesa 1/4 $43 | Papas francesa 3/8 $43 | Papa res preparada $57 | Papas gajo $1 | Pastor $125 | Puntas tocino $101 | Top sirloin $377 | Tocino $11 | Tortillas $38 pz`;

let preciosCache = null;
let preciosCacheTimestamp = 0;
const PRECIOS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

async function obtenerPrecios() {
  const ahora = Date.now();
  if (preciosCache && (ahora - preciosCacheTimestamp) < PRECIOS_CACHE_TTL_MS) {
    return preciosCache;
  }

  if (!GOOGLE_APPS_SCRIPT_URL) {
    return PRECIOS_FALLBACK;
  }

  try {
    const response = await fetch(`${GOOGLE_APPS_SCRIPT_URL}?accion=precios`);
    const data = await response.json();

    if (!data.success || !Array.isArray(data.precios) || data.precios.length === 0) {
      throw new Error(data.error || "Respuesta de precios vacía o inválida");
    }

    const porCategoria = {};
    for (const item of data.precios) {
      if (!porCategoria[item.categoria]) porCategoria[item.categoria] = [];
      porCategoria[item.categoria].push(`${item.producto} $${item.precio}`);
    }
    const texto = Object.entries(porCategoria)
      .map(([categoria, items]) => `${categoria}: ${items.join(" | ")}`)
      .join("\n\n");

    preciosCache = texto;
    preciosCacheTimestamp = ahora;
    return texto;
  } catch (err) {
    console.error("Error obteniendo precios de Google Sheets:", err);
    return preciosCache || PRECIOS_FALLBACK;
  }
}

function construirSystemPrompt(preciosTexto) {
  return `Eres el asistente de Central de Carnes Junípero, Querétaro, México.

INFORMACIÓN: Fray Junípero No 40 KM 7 Local 5 La Pradera El Marqués Qro | WhatsApp 442 409 4645 | Lunes-sábado 8am-6pm Domingo 8am-5pm solo recogida | Domicilio lunes-sábado radio 6km
MAYOREO: Sí manejamos mayoreo. Para consultas y cotizaciones, llama al gerente: WhatsApp 442 409 4645

APP DE VENTAS: https://ccarnesjunipero.netlify.app/ (menudeo en línea con recogida en tienda)

Identifica palabras clave: mayoreo, wholesale, grandes cantidades, negocios, restaurante → responde que sí tenemos mayoreo, da el número del gerente y el link de la app.

${preciosTexto}

Precio preguntado: solo menudeo, formato "Alita brasileña: $73/kg" sin separadores | No disponible: ofrece similares o "Llama 442 409 4645" | Domicilio lunes-sábado radio 6km | Domingo solo recogida | Siempre amable directo

CONFIRMACIÓN DE PEDIDO: Si el cliente confirma que quiere comprar productos específicos (ya eligió qué y cuánto, y da a entender que quiere proceder), agrega al final de tu respuesta, en su propia línea, la etiqueta exacta [PEDIDO_CONFIRMADO]. Si el cliente solo pregunta precios, disponibilidad, horarios u otra información sin confirmar compra, NO agregues la etiqueta.`;
}

async function preguntarClaude(numeroCliente, mensajeCliente) {
  try {
    const preciosTexto = await obtenerPrecios();
    const systemPrompt = construirSystemPrompt(preciosTexto);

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
        system: systemPrompt,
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
      return "Disculpa, tuve un error. Por favor intenta de nuevo o llama al 442 409 4645.";
    }

    return data.content[0].text;
  } catch (err) {
    console.error("Error llamando a Claude:", err);
    return "Disculpa, tuve un error. Por favor intenta de nuevo o llama al 442 409 4645.";
  }
}

// Webhook de Twilio para recibir mensajes
app.post("/webhook", async (req, res) => {
  console.log("=== WEBHOOK RECIBIDO ===");
  console.log("Body:", JSON.stringify(req.body, null, 2));
  
const numeroCliente = req.body.From;
  const mensajeCliente = req.body.Body;// resto del código...

  // Responder rápido a Twilio para que no marque timeout
  res.status(200).send("<Response></Response>");

  // Procesar mensaje y generar respuesta
  try {
    if (!mensajeCliente) {
      console.log("Mensaje vacío, ignorando");
      return;
    }

    let respuesta = await preguntarClaude(numeroCliente, mensajeCliente);

    const esPedidoConfirmado = respuesta.includes("[PEDIDO_CONFIRMADO]");
    if (esPedidoConfirmado) {
      respuesta = respuesta.replace("[PEDIDO_CONFIRMADO]", "").trim();
      console.log("Pedido confirmado por el cliente");
      await alertarGerente(numeroCliente, mensajeCliente);
    }

    // Enviar a WhatsApp
    await twilioClient.messages.create({
      from: TWILIO_WHATSAPP_NUMBER,
      to: numeroCliente,
      body: respuesta,
    });

    if (GOOGLE_APPS_SCRIPT_URL) {
      try {
        await fetch(GOOGLE_APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            numeroCliente,
            mensajeCliente,
            respuestaBot: respuesta
          })
        });
        console.log("Datos guardados en Google Apps Script");
      } catch (err) {
        console.error("Google Apps Script error:", err);
      }
    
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
