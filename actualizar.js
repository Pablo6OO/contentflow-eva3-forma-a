const srcDb = db.getSiblingDB("contentflow");
const anaDb = db.getSiblingDB("contentflow_analitica");
const TAMANO_LOTE = 100;

function insertarEnLotes(coleccion, docs) {
  coleccion.deleteMany({});
  for (let i = 0; i < docs.length; i += TAMANO_LOTE) {
    const lote = docs.slice(i, i + TAMANO_LOTE);
    coleccion.insertMany(lote, { ordered: false });
  }
}

function esComentarioValido(comentario) {
  if (typeof comentario !== "string") return false;
  return comentario.trim().length > 0;
}

function normalizarPais(paisRaw) {
  const limpio = typeof paisRaw === "string" ? paisRaw.trim() : "";
  if (!limpio) return "";
  return limpio.charAt(0).toUpperCase() + limpio.slice(1).toLowerCase();
}

function calcularSegmento(total) {
  if (total >= 40) return "Alto";
  if (total >= 10) return "Medio";
  if (total >= 1) return "Bajo";
  return "Inactivo";
}

function redondear1Decimal(valor) {
  return Math.round(valor * 10) / 10;
}

function calcularEstadoCampana(cumplReacts, cumplComms) {
  if (cumplReacts >= 100 && cumplComms >= 100) return "Cumplida";
  if (cumplReacts >= 100 || cumplComms >= 100) return "Parcial";
  return "No cumplida";
}

// Leer datos base una sola vez
print("Leyendo colecciones base desde contentflow...");
const pubs = srcDb.publicaciones.find().toArray();
const users = srcDb.usuarios.find().toArray();
const camps = srcDb.campanas.find().toArray();
const reacts = srcDb.reacciones_limpias.find({}, { publicacion_id: 1, usuario_id: 1 }).toArray();
const comms = srcDb.comentarios.find({}, { publicacion_id: 1, usuario_id: 1, comentario: 1 }).toArray();

// Contadores por publicación y por usuario
const reactCountByPub = new Map();
const reactCountByUser = new Map();
for (const r of reacts) {
  if (r.publicacion_id) {
    reactCountByPub.set(r.publicacion_id, (reactCountByPub.get(r.publicacion_id) || 0) + 1);
  }
  if (r.usuario_id) {
    reactCountByUser.set(r.usuario_id, (reactCountByUser.get(r.usuario_id) || 0) + 1);
  }
}

const commCountByPub = new Map();
const commCountByUser = new Map();
for (const c of comms) {
  if (!esComentarioValido(c.comentario)) continue;
  if (c.publicacion_id) {
    commCountByPub.set(c.publicacion_id, (commCountByPub.get(c.publicacion_id) || 0) + 1);
  }
  if (c.usuario_id) {
    commCountByUser.set(c.usuario_id, (commCountByUser.get(c.usuario_id) || 0) + 1);
  }
}

const pubCountByUser = new Map();
for (const p of pubs) {
  if (p.usuario_id) {
    pubCountByUser.set(p.usuario_id, (pubCountByUser.get(p.usuario_id) || 0) + 1);
  }
}

// 1. interacciones_publicacion
const docsPublicaciones = pubs.map((p) => {
  const fechaDate = new Date(p.fecha_publicacion);
  const reacciones = reactCountByPub.get(p._id) || 0;
  const comentarios = commCountByPub.get(p._id) || 0;
  return {
    _id: p._id,
    categoria: p.categoria,
    tipo: p.tipo,
    fecha_publicacion: fechaDate,
    hora: Number.isNaN(fechaDate.getTime()) ? null : fechaDate.getUTCHours(),
    reacciones,
    comentarios,
    interacciones: reacciones + comentarios
  };
});

insertarEnLotes(anaDb.interacciones_publicacion, docsPublicaciones);
print("Total en interacciones_publicacion:", anaDb.interacciones_publicacion.countDocuments());

// 2. actividad_usuario
const docsUsuarios = users.map((u) => {
  const interacciones =
    (pubCountByUser.get(u._id) || 0) +
    (reactCountByUser.get(u._id) || 0) +
    (commCountByUser.get(u._id) || 0);

  return {
    _id: u._id,
    nombre: u.nombre,
    pais: normalizarPais(u.pais),
    dispositivo: u.dispositivo,
    interacciones,
    segmento: calcularSegmento(interacciones)
  };
});

insertarEnLotes(anaDb.actividad_usuario, docsUsuarios);
print("Total en actividad_usuario:", anaDb.actividad_usuario.countDocuments());

// 3. cumplimiento_campanas
const docsCampanas = camps.map((camp) => {
  const pubsAsociadas = Array.isArray(camp.publicaciones_asociadas)
    ? camp.publicaciones_asociadas
    : [];

  let reaccionesLogradas = 0;
  let comentariosLogrados = 0;

  for (const pubId of pubsAsociadas) {
    reaccionesLogradas += reactCountByPub.get(pubId) || 0;
    comentariosLogrados += commCountByPub.get(pubId) || 0;
  }

  const metaReacciones = camp.metricas_objetivo?.reacciones ?? 0;
  const metaComentarios = camp.metricas_objetivo?.comentarios ?? 0;

  const cumplimientoReacciones =
    metaReacciones > 0 ? redondear1Decimal((reaccionesLogradas / metaReacciones) * 100) : 0;
  const cumplimientoComentarios =
    metaComentarios > 0 ? redondear1Decimal((comentariosLogrados / metaComentarios) * 100) : 0;

  return {
    _id: camp._id,
    nombre: camp.nombre,
    reacciones_logradas: reaccionesLogradas,
    comentarios_logrados: comentariosLogrados,
    meta_reacciones: metaReacciones,
    meta_comentarios: metaComentarios,
    cumplimiento_reacciones: cumplimientoReacciones,
    cumplimiento_comentarios: cumplimientoComentarios,
    estado: calcularEstadoCampana(cumplimientoReacciones, cumplimientoComentarios)
  };
});

insertarEnLotes(anaDb.cumplimiento_campanas, docsCampanas);
print("Total en cumplimiento_campanas:", anaDb.cumplimiento_campanas.countDocuments());