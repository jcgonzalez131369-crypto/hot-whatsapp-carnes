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

// ---------------------------------------------------------------
// SUCURSALES – el bot atiende las 3 de forma centralizada
// ---------------------------------------------------------------
const SUCURSAL_DEFAULT = "junipero";

const SUCURSALES = {
  junipero: {
    nombre: "Junípero",
    direccion: "Fray Junípero No 40 KM 7 Local 5, La Pradera, El Marqués, Qro.",
    telefono: "442 409 4645",
    alertaWhatsapp: "whatsapp:+5214424094645",
    domicilio: true,
    radioKm: 6,
    horario: "Lunes a sábado 8am-6pm, domingo 8am-5pm (domingo solo recoger en tienda)",
  },
  pradera: {
    nombre: "Pradera",
    direccion: "Calle Gacela esq. León, frente al Asturiano, La Pradera, C.P. 76269, Querétaro",
    telefono: "442 738 7152",
    alertaWhatsapp: "whatsapp:+524427387152",
    domicilio: true,
    radioKm: 6, // TODO: confirmar radio de entrega de Pradera
    horario: "8am a 5pm", // TODO: confirmar si aplica todos los días
  },
  mirador: {
    nombre: "Mirador",
    direccion: "Prol. Constituyentes Ote. 202, Local 2, C.P. 76246, Querétaro",
    telefono: "442 505 2220",
    alertaWhatsapp: "whatsapp:+524425052220",
    domicilio: false, // solo recoger en tienda
    radioKm: 0,
    horario: "8am a 6pm", // TODO: confirmar si aplica todos los días
  },
};

// ---------------------------------------------------------------
// MEMORIA DE CONVERSACIÓN por número de cliente (en RAM; se reinicia al redeployar)
// ---------------------------------------------------------------
const MAX_MENSAJES_HISTORIAL = 12;
const CONVERSACION_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
const conversaciones = new Map();

function obtenerConversacion(numeroCliente) {
  const existente = conversaciones.get(numeroCliente);
  if (existente && Date.now() - existente.ultimo < CONVERSACION_TTL_MS) {
    existente.ultimo = Date.now();
    return existente;
  }
  const nueva = { mensajes: [], ultimo: Date.now() };
  conversaciones.set(numeroCliente, nueva);
  return nueva;
}

function recortarHistorial(conv) {
  while (conv.mensajes.length > MAX_MENSAJES_HISTORIAL) conv.mensajes.shift();
  // La API exige que el primer mensaje sea del usuario
  while (conv.mensajes.length && conv.mensajes[0].role !== "user") conv.mensajes.shift();
}

setInterval(() => {
  const ahora = Date.now();
  for (const [numero, conv] of conversaciones) {
    if (ahora - conv.ultimo > CONVERSACION_TTL_MS) conversaciones.delete(numero);
  }
}, 30 * 60 * 1000).unref();

const REGEX_PEDIDO = /\[PEDIDO_CONFIRMADO(?::([a-zA-Z]+))?\]/;

async function alertarGerente(numeroCliente, sucursalKey, conv) {
  const sucursal = SUCURSALES[sucursalKey] || SUCURSALES[SUCURSAL_DEFAULT];
  const resumen = conv.mensajes
    .slice(-6)
    .map((m) => `${m.role === "user" ? "Cliente" : "Bot"}: ${m.content.replace(REGEX_PEDIDO, "").trim()}`)
    .join("\n");

  try {
    await twilioClient.messages.create({
      from: TWILIO_WHATSAPP_NUMBER,
      to: sucursal.alertaWhatsapp,
      body: `🔔 NUEVO PEDIDO – Sucursal ${sucursal.nombre}\n\nCliente: ${numeroCliente}\n\n${resumen}`.slice(0, 1500),
    });
    console.log(`Alerta enviada a gerente de ${sucursal.nombre}`);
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

function describirSucursales() {
  return Object.values(SUCURSALES)
    .map((s) => {
      const entrega = s.domicilio
        ? `Servicio a domicilio lunes-sábado en un radio de ${s.radioKm} km (domingo solo recoger en tienda)`
        : "SIN servicio a domicilio: solo recoger en tienda";
      const horario = s.horario ? `Horario: ${s.horario}` : "Horario: no confirmado, si preguntan invita a llamar a la sucursal";
      return `- ${s.nombre}: ${s.direccion} | Tel/WhatsApp ${s.telefono} | ${entrega} | ${horario}`;
    })
    .join("\n");
}

function construirSystemPrompt(preciosTexto) {
  return `Eres el asistente de Central de Carnes, Querétaro, México. Atiendes de forma centralizada las 3 sucursales y diriges cada venta a la sucursal que le corresponde al cliente.

SUCURSALES:
${describirSucursales()}

CÓMO DIRIGIR LA VENTA SEGÚN LA UBICACIÓN DEL CLIENTE:
- Antes de hablar de entrega o de recoger en tienda, si no sabes dónde está el cliente, pregúntale su colonia o zona (o que comparta su ubicación de WhatsApp). Preguntar precios o productos NO requiere ubicación; no la pidas para eso.
- Cliente cerca de Junípero o Pradera: ofrécele domicilio (si queda dentro del radio) o recoger en esa sucursal.
- Cliente cerca del Mirador: el Mirador NO tiene domicilio. Ofrécele recoger en el Mirador; y si su zona queda dentro del radio de Junípero o Pradera, ofrécele también domicilio desde esa sucursal.
- Si no estás seguro de si la zona del cliente entra en el radio de entrega, dilo con honestidad y sugiere confirmar llamando a la sucursal; no prometas domicilio sin certeza.
- Nunca ofrezcas domicilio desde el Mirador.
- Los precios son los mismos en todas las sucursales, excepto esta promoción: Pechuga sin hueso a $115/kg SOLO en sucursal Pradera. En Junípero y Mirador cuesta el precio de la lista. Menciónala cuando pregunten por pechuga sin hueso.
MAYOREO: Sí manejamos mayoreo. Para consultas y cotizaciones, llama al gerente: WhatsApp 442 409 4645

APP DE VENTAS: https://ccarnesjunipero.netlify.app/ (menudeo en línea para recoger en tienda)
EN TODAS LAS CONVERSACIONES: da siempre los precios cuando el cliente pregunte por un producto o por la lista, y sugiere siempre la app de ventas (con el link) como forma de hacer su pedido, sin importar la sucursal ni si es domicilio o recoger. Al hablar de ir por el pedido a la sucursal, di siempre "recoger en tienda" (nunca "recogida en tienda"). Menciónala al menos una vez por conversación, de forma natural y sin repetirla en cada mensaje.

Identifica palabras clave: mayoreo, wholesale, grandes cantidades, negocios, restaurante → responde que sí tenemos mayoreo, da el número del gerente y el link de la app.

${preciosTexto}

Precio preguntado: solo menudeo, formato "Alita brasileña: $73/kg" sin separadores | No disponible: ofrece similares o "Llama 442 409 4645" | Siempre amable directo

CONFIRMACIÓN DE PEDIDO: Si el cliente confirma que quiere comprar productos específicos (ya eligió qué y cuánto, y da a entender que quiere proceder), la sucursal debe estar definida y debes saber si es domicilio o recoger (y la dirección de entrega si es domicilio); si falta algo de eso, pregúntalo primero. Cuando todo esté claro, agrega al final de tu respuesta, en su propia línea, la etiqueta exacta [PEDIDO_CONFIRMADO:sucursal] con la sucursal en minúsculas: junipero, pradera o mirador. Ejemplo: [PEDIDO_CONFIRMADO:mirador]. Incluye en tu respuesta un resumen breve del pedido (productos, cantidades, domicilio o recoger, dirección). Si el cliente solo pregunta precios, disponibilidad, horarios u otra información sin confirmar compra, NO agregues la etiqueta. No repitas la etiqueta si ya la emitiste antes en esta conversación para el mismo pedido; solo si hace un pedido nuevo.
IMPORTANTE SOBRE EL AVISO AL GERENTE: el sistema avisa automáticamente por WhatsApp al gerente de la sucursal en cuanto tu respuesta lleva la etiqueta [PEDIDO_CONFIRMADO:sucursal]. Por eso, cuando el cliente responda que sí confirma el pedido (aunque diga "avisa al gerente" o "manda whats"), TU RESPUESTA DEBE LLEVAR LA ETIQUETA, sin falta. Nunca le des al cliente el link ni el número del gerente para que avise él mismo un pedido, y nunca digas que no puedes avisar a la sucursal. Cierra diciendo que ya avisaste a la sucursal para que le preparen su pedido. Solo da el número del gerente para consultas de mayoreo.`;
}

async function preguntarClaude(conv, mensajeCliente) {
  const ERROR_GENERICO = "Disculpa, tuve un error. Por favor intenta de nuevo o llama al 442 409 4645.";
  conv.mensajes.push({ role: "user", content: mensajeCliente });
  recortarHistorial(conv);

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
        messages: conv.mensajes,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Error de Anthropic:", data);
      conv.mensajes.pop(); // no guardar el mensaje fallido
      return ERROR_GENERICO;
    }

    // Tomar solo los bloques de texto (la respuesta puede traer otros tipos de bloque primero)
    const texto = (Array.isArray(data.content) ? data.content : [])
      .filter((b) => b.type === "text" && b.text)
      .map((b) => b.text)
      .join("\n")
      .trim();

    if (!texto) {
      console.error("Respuesta de Anthropic sin texto:", JSON.stringify(data));
      conv.mensajes.pop();
      return ERROR_GENERICO;
    }

    conv.mensajes.push({ role: "assistant", content: texto });
    recortarHistorial(conv);
    return texto;
  } catch (err) {
    console.error("Error llamando a Claude:", err);
    conv.mensajes.pop();
    return ERROR_GENERICO;
  }
}

// Webhook de Twilio para recibir mensajes
app.post("/webhook", async (req, res) => {
  console.log("=== WEBHOOK RECIBIDO ===");
  console.log("Body:", JSON.stringify(req.body, null, 2));
  
  const numeroCliente = req.body.From;
  let mensajeCliente = req.body.Body;

  // Si el cliente comparte su ubicación de WhatsApp (pin), Twilio manda Latitude/Longitude
  if (!mensajeCliente && req.body.Latitude && req.body.Longitude) {
    const direccion = req.body.Address ? `${req.body.Address} ` : "";
    mensajeCliente = `[El cliente compartió su ubicación de WhatsApp: ${direccion}(lat ${req.body.Latitude}, lng ${req.body.Longitude})]`;
  }

  // Responder rápido a Twilio para que no marque timeout
  res.status(200).send("<Response></Response>");

  // Procesar mensaje y generar respuesta
  try {
    if (!mensajeCliente) {
      console.log("Mensaje vacío, ignorando");
      return;
    }

    const conv = obtenerConversacion(numeroCliente);
    let respuesta = await preguntarClaude(conv, mensajeCliente);

    const matchPedido = respuesta.match(REGEX_PEDIDO);
    if (matchPedido) {
      const sucursalKey = (matchPedido[1] || "").toLowerCase();
      respuesta = respuesta.replace(REGEX_PEDIDO, "").trim();
      console.log(`Pedido confirmado por el cliente (sucursal: ${sucursalKey || "no indicada"})`);
      await alertarGerente(numeroCliente, sucursalKey, conv);
    }

    // Enviar a WhatsApp
    await twilioClient.messages.create({
      from: TWILIO_WHATSAPP_NUMBER,
      to: numeroCliente,
    body: respuesta.replace(/\*\*(.+?)\*\*/g, "*$1*"),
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
