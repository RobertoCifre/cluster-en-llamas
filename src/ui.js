/* ============================================================================
   ui.js — interfaz: terminal, panel de misión, mapa de niveles, mapa del
   cluster, editor YAML, visor de chuletas y partida guardada.
   ========================================================================== */
"use strict";

const VERSION_JUEGO = "3.9.2";
const CLAVE_PARTIDA = "eksquest3";
const NUEVOS_AL_PRINCIPIO = 6;   // la v3.1 metió 6 niveles nuevos delante: los de la v2/3.0 suben 6 puestos
let P = {hechos:{}, actual:1, pistas:{}, solucion:{}};
let SUPERADO_AHORA = false;
const $ = id => document.getElementById(id);
const escHTML = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

/* ---------- partida ---------- */
function guardarPartida(){ try { localStorage.setItem(CLAVE_PARTIDA, JSON.stringify(P)); } catch(e){} }
// Una partida que viene de fuera (fichero, código EKSQ1 o localStorage). Se copia SOLO lo que el juego entiende y con su tipo:
// así un JSON preparado no puede colar HTML ni código (p. ej. texto en vez de números en «hechos»), ni tocar prototipos.
const MAX_PARTIDA = 64 * 1024;       // una partida de verdad ocupa menos de 2 KB
const entero = (v, min, max) => typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : undefined;
function limpiarNiveles(o, valor){
  const r = {};
  if (o && typeof o === "object" && !Array.isArray(o))
    for (const k of Object.keys(o)) if (/^\d{1,3}$/.test(k) && nivelValido(+k)){ const v = valor(o[k]); if (v !== undefined) r[String(+k)] = v; }
  return r;
}
function normalizarPartida(j){
  if (!j || typeof j !== "object" || Array.isArray(j)) j = {};
  const q = {hechos:limpiarNiveles(j.hechos, v => entero(v, 0, 100)), actual:nivelValido(j.actual) ? j.actual : 0,      // 0 = no vale: quien carga elige el primer nivel sin hacer
            
             pistas:limpiarNiveles(j.pistas, v => entero(v, 0, 9)), solucion:limpiarNiveles(j.solucion, v => v === true ? true : undefined)};
  const ex = j.examen;
  if (ex && typeof ex === "object" && nivelValido(ex.nivel) && entero(ex.inicio, 0, 8.64e15) !== undefined){
    q.examen = {nivel:ex.nivel, inicio:ex.inicio};
    if (ex.cerrado === true){ q.examen.cerrado = true; q.examen.nota = entero(ex.nota, 0, 100) ?? 0; }
  }
  for (const k of ["persistente", "persistentePedido"]) if (typeof j[k] === "boolean") q[k] = j[k];
  if (entero(j.ultimaCopia, 0, 8.64e15) !== undefined) q.ultimaCopia = j.ultimaCopia;
  return q;
}
function cargarPartida(){
  try {
    const j = JSON.parse(localStorage.getItem(CLAVE_PARTIDA));
    if (j && j.hechos){ P = normalizarPartida(j); if (!nivelValido(P.actual)) P.actual = siguientePendiente(1) || 1; return "ok"; }
    const v2 = JSON.parse(localStorage.getItem("eksquest2"));
    if (v2 && v2.hechos){
      const mueve = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [String(parseInt(k, 10) + NUEVOS_AL_PRINCIPIO), v]));
      P = normalizarPartida({hechos:mueve(v2.hechos), actual:1, pistas:mueve(v2.pistas), solucion:mueve(v2.solucion)});
      P.actual = siguientePendiente(1) || 1; guardarPartida(); return "migrada";
    }
    const viejo = JSON.parse(localStorage.getItem("eksquest"));
    if (viejo && viejo.nivel){
      const mapa = {1:1, 2:4, 3:8, 4:10, 5:12, 6:17, 7:15, 8:34, 9:24, 10:37, 11:40, 12:49};
      for (let k = 1; k < viejo.nivel && k <= 12; k++) P.hechos[mapa[k] + NUEVOS_AL_PRINCIPIO] = 100;
      P.actual = siguientePendiente(1) || 1; guardarPartida(); return "migrada";
    }
  } catch(e){}
  return "nueva";
}
const xpTotal = () => Object.values(P.hechos).reduce((a, b) => a + (typeof b === "number" && Number.isFinite(b) ? b : 0), 0);
const RANGOS = [[0, "🐣 Becario de Kubernetes"], [300, "📦 Junior de pods"], [900, "🔧 Operador de cluster"], [2000, "🛠️ Administrador EKS"],
                [3300, "🚒 SRE de guardia"], [4600, "🔬 Cirujano de contenedores"], [6000, "👑 Maestro EKS"], [7300, "🎓 Listo para la CKA"]];
function rangoDe(x){ let r = RANGOS[0][1]; for (const [d, n] of RANGOS) if (x >= d) r = n; return r; }
function rango(){ return rangoDe(xpTotal()); }
function proximoRango(){ const x = xpTotal(); const s = RANGOS.find(([d]) => d > x); return s ? {nombre:s[1], faltan:s[0] - x} : null; }
// Todos los niveles están abiertos: cada uno va a su ritmo (y en varios ordenadores no hace falta nada).
const nivelValido = id => Number.isInteger(id) && id >= 1 && id <= MAX;
function desbloqueado(id){ return nivelValido(id); }
function irANivel(id){
  if (!id){ irA(null); return; }
  irA(id);
}
function siguientePendiente(desde){ for (let k = desde; k <= MAX; k++) if (!(k in P.hechos)) return k; for (let k = 1; k < desde; k++) if (!(k in P.hechos)) return k; return null; }

/* ---------- salida en pantalla ---------- */
function pintarSalida(t, cls){
  const sal = $("salida"); if (!sal) { (typeof SALIDA_PRUEBAS !== "undefined") && SALIDA_PRUEBAS.push({t, cls}); return; }
  const d = document.createElement("div");
  if (cls === "c-cian-sin-prompt"){ d.className = "c-cian"; d.textContent = t; }
  else { if (cls) d.className = cls; d.textContent = t; }
  sal.appendChild(d);
  while (sal.childNodes.length > 1500) sal.removeChild(sal.firstChild);
  sal.scrollTop = sal.scrollHeight;
}
function pintarHTML(h){ const sal = $("salida"); if (!sal){ (typeof SALIDA_PRUEBAS !== "undefined") && SALIDA_PRUEBAS.push({t:h.replace(/<[^>]+>/g, ""), cls:"html"}); return; } const d = document.createElement("div"); d.innerHTML = h; sal.appendChild(d); sal.scrollTop = sal.scrollHeight; }

/* ---------- el juego ---------- */
const NIVEL = () => NIVELES[P.actual];
const JUEGO = {
  nivelNs(){ const n = NIVEL(); if (!n) return null; const ns = `nivel-${n.id}`; return S && S.ns[ns] ? ns : null; },
  esPregunta(){ return NIVEL() && NIVEL().tipo === "pregunta"; },
  cambioPrompt(){ const p = $("prompt"); if (p) p.textContent = MODO ? MODO.prompt.trim() : "$"; },
  trasComando(){ if (typeof document !== "undefined" && $("mapa")) pintarPanel(); comprobar(true); },
  marca(que){ if (que === "curl-lb" && S.datos) S.datos.curlLB = true; },
  alBorrar(o){},
  comando(c, args){
    switch (c){
      case "help": case "ayuda": case "?": ayuda(args[0]); return true;
      case "clear": case "cls": { const s = $("salida"); if (s) s.innerHTML = ""; return true; }
      case "mision": case "misión": mostrarMision(); return true;
      case "pista": pedirPista(); return true;
      case "comprobar": comprobar(false); return true;
      case "responder": responder(args.join(" ")); return true;
      case "siguiente": {
        irANivel(P.actual >= MAX ? null : P.actual + 1); return true; }
      case "anterior": irANivel(Math.max(1, P.actual - 1)); return true;
      case "nivel": { const n = parseInt(args[0], 10); if (!(n >= 1 && n <= MAX)){ out(`Uso: nivel <1-${MAX}>`, "c-am"); return true; } irANivel(n); return true; }
      case "repetir": case "reiniciar": irA(P.actual); return true;
      case "solucion": case "solución": verSolucion(); return true;
      case "mapa": mapaTexto(); return true;
      case "chuletas": case "chuleta": abrirChuletas(args[0]); return true;
      case "exportar": case "guardar": exportarPartida(); return true;
      case "importar": case "cargar": if (args.length) importarPartida(args.join(" ")); else if (typeof document !== "undefined") cargarDesdeFichero(); else out("Uso: importar <código EKSQ1:…>", "c-am"); return true;
      case "experto": out("Ya no hace falta: todos los niveles están abiertos. Salta con «nivel N» o pulsa el número en el mapa.", "c-dim"); return true;
      case "progreso": case "estado": case "rango": { const pr = proximoRango(); out(`${rango()} · ${xpTotal()} XP · ${Object.keys(P.hechos).length}/${MAX} niveles${pr ? ` · siguiente rango: ${pr.nombre} (faltan ${pr.faltan} XP)` : " · rango máximo"}`, "c-mag"); return true; }
    }
    return false;
  },
};
function nsDelNivel(n){ return S && S.ns && S.ns["nivel-" + n.id] ? "nivel-" + n.id : null; }
function lineaNs(n){ const ns = nsDelNivel(n); return ns ? `📁 Namespace de este nivel: ${ns}  →  añade  -n ${ns}  a tus comandos (en este juego el namespace es siempre «nivel-» + el número del nivel)` : "📁 Este nivel no tiene namespace propio: se trabaja con los nodos, con kube-system o con AWS"; }
function textoMision(n){ return `━━━ NIVEL ${n.id} · ${MUNDOS[n.mundo - 1]} · ${n.t} ━━━\n${n.m}`; }
function mostrarMision(){ const n = NIVEL(); out(textoMision(n), "c-am"); out(lineaNs(n), "c-cian"); if (n.trasMision) n.trasMision(); }
// dos líneas en blanco entre lo que había (p. ej. el nivel superado) y el nivel que empieza
function separarNivel(){
  const s = typeof document !== "undefined" && $("salida");
  if (!s){ out(""); return; }
  if (s.childNodes.length){ const d = document.createElement("div"); d.className = "sep-nivel"; s.appendChild(d); }
}
function irA(id){
  if (!id){ out("🏆 ¡Has superado los 76 niveles! Ahora, a practicarlo en un cluster de verdad: kind o minikube en tu PC, o un EKS de pruebas.", "c-ok"); return; }
  P.actual = id; SUPERADO_AHORA = false;
  if (NIVELES[id] && NIVELES[id].tiempo) P.examen = {nivel:id, inicio:Date.now()};
  guardarPartida();
  MODO = null; JUEGO.cambioPrompt();
  estadoBase();
  try { NIVEL().prep(); } catch(e){ out("Error preparando el nivel: " + e.message, "c-err"); }
  reconciliar();
  separarNivel();
  mostrarMision();
  if (NIVEL().tipo === "pregunta") out("(nivel de PREGUNTA: investiga con kubectl/aws y contesta con «responder <valor>»)", "c-dim");
  else out("(nivel de MISIÓN: se supera solo en cuanto el cluster quede bien)", "c-dim");
  if (typeof document !== "undefined" && $("mapa")) pintarPanel();
}
function pedirPista(){
  const n = NIVEL(); const k = P.pistas[n.id] || 0;
  if (k >= n.p.length){ out("No hay más pistas en este nivel. Si sigues atascado: «solucion» (el nivel valdrá 0 XP).", "c-am"); return; }
  P.pistas[n.id] = k + 1; guardarPartida();
  out(`💡 Pista ${k + 1}/${n.p.length} (−20 XP): ${n.p[k]}`, "c-am");
  if (typeof document !== "undefined" && $("mapa")) pintarPanel();
}
function verSolucion(){
  const n = NIVEL();
  if (!P.solucion[n.id] && typeof confirm === "function" && typeof document !== "undefined" && !confirm("¿Ver la solución? Si aún no lo has superado, este nivel valdrá 0 XP.")) return;
  P.solucion[n.id] = true; guardarPartida();
  out("📖 Solución:\n" + n.sol, "c-mag");
}
function pctTareas(n){ const t = n.tareas || []; if (!t.length) return 0; let b = 0; for (const x of t){ try { if (x.ok()) b++; } catch(e){} } return Math.round(100 * b / t.length); }

/* ---------- copia de la partida: fichero .json o código para copiar/pegar ---------- */
function codigoPartida(){ return "EKSQ1:" + b64e(JSON.stringify({juego:"cluster-en-llamas", version:VERSION_JUEGO, fecha:new Date().toISOString(), partida:P})); }
function exportarPartida(){
  const codigo = codigoPartida();
  P.ultimaCopia = Date.now(); guardarPartida();
  if (typeof document === "undefined"){ out(codigo); return codigo; }
  try {
    const a = document.createElement("a");
    a.href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify({juego:"cluster-en-llamas", version:VERSION_JUEGO, fecha:new Date().toISOString(), partida:P}, null, 1));
    a.download = `cluster-en-llamas-partida-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
  } catch(e){}
  out(`💾 Partida guardada en un fichero (${Object.keys(P.hechos).length}/${MAX} niveles · ${xpTotal()} XP): mira tus Descargas.\nTambién puedes copiar este código y guardarlo donde quieras (una nota, un correo…). Con «importar <código>» o el botón 📂 la recuperas, en este u otro navegador:`, "c-ok");
  out(codigo, "c-dim");
  try { if (navigator.clipboard) navigator.clipboard.writeText(codigo).then(() => out("(código copiado al portapapeles)", "c-dim"), () => {}); } catch(e){}
  return codigo;
}
function importarPartida(texto){
  let datos = null;
  const t = String(texto || "").trim();
  if (t.length > MAX_PARTIDA){ out(`❌ Eso es demasiado grande para ser una partida (${Math.round(t.length / 1024)} KB; una de verdad ocupa menos de 2 KB). No lo cargo.`, "c-err"); return false; }
  try { datos = t.startsWith("EKSQ1:") ? JSON.parse(b64d(t.slice(6))) : JSON.parse(t); } catch(e){ datos = null; }
  const np = datos && (datos.partida || datos);
  if (!np || typeof np.hechos !== "object" || np.hechos === null){ out("❌ Eso no es una partida de Cluster en Llamas (ni un fichero .json guardado con 💾, ni un código EKSQ1:…).", "c-err"); return false; }
  const limpia = normalizarPartida(np);
  const ignorados = Object.keys(np.hechos).length - Object.keys(limpia.hechos).length;
  const actuales = Object.keys(P.hechos).length, nuevos = Object.keys(limpia.hechos).length;
  if (actuales > nuevos && typeof confirm === "function" && typeof document !== "undefined" && !confirm(`La partida que cargas tiene ${nuevos} niveles y la actual ${actuales}. ¿Reemplazar la actual?`)) return false;
  P = limpia;
  guardarPartida();
  if (ignorados > 0) out(`⚠️ He ignorado ${ignorados} dato${ignorados === 1 ? "" : "s"} de «hechos» que no son de una partida válida (solo se aceptan niveles del 1 al ${MAX} con XP de 0 a 100).`, "c-am");
  out(`📂 Partida cargada: ${Object.keys(P.hechos).length}/${MAX} niveles · ${xpTotal()} XP · ${rango()}`, "c-ok");
  irA(nivelValido(P.actual) ? P.actual : (siguientePendiente(1) || 1));
  return true;
}
function cargarDesdeFichero(){
  const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json,text/plain";
  i.onchange = () => { const f = i.files && i.files[0]; if (!f) return;
    if (f.size > MAX_PARTIDA){ out(`❌ «${f.name}» es demasiado grande para ser una partida (${Math.round(f.size / 1024)} KB; una de verdad ocupa menos de 2 KB). No lo cargo.`, "c-err"); return; }
    const r = new FileReader(); r.onload = () => importarPartida(String(r.result)); r.readAsText(f); };
  i.click();
}
function pedirPersistencia(){
  try { if (navigator.storage && navigator.storage.persist && !P.persistentePedido){ P.persistentePedido = true; guardarPartida(); navigator.storage.persist().then(ok => { P.persistente = !!ok; guardarPartida(); }, () => {}); } } catch(e){}
}
function recordarCopia(){
  const n = Object.keys(P.hechos).length;
  const dias = P.ultimaCopia ? (Date.now() - P.ultimaCopia) / 86400000 : null;
  if (n >= 5 && (dias === null ? n % 10 === 0 : dias > 14)) out(`💾 Consejo: ${dias === null ? "aún no has hecho ninguna copia de tu partida" : `tu última copia es de hace ${Math.floor(dias)} días`}. Pulsa «💾 Guardar» (o escribe «exportar») por si borras los datos del navegador.`, "c-am");
}
function premio(n){ if (Array.isArray(n.tareas)) return Math.round(Math.max(0, (P.solucion[n.id] && !(n.id in P.hechos) ? 0 : 100 - 20 * (P.pistas[n.id] || 0))) * pctTareas(n) / 100); return P.solucion[n.id] && !(n.id in P.hechos) ? 0 : Math.max(0, 100 - 20 * (P.pistas[n.id] || 0)); }
function superar(){
  const n = NIVEL(); if (SUPERADO_AHORA) return; SUPERADO_AHORA = true;
  const antes = P.hechos[n.id], xp = premio(n), rangoAntes = rango();
  P.hechos[n.id] = Math.max(antes || 0, xp); guardarPartida();
  const rangoAhora = rango();
  pintarHTML(`<div class="gana">✅ ¡NIVEL ${n.id} SUPERADO! ${antes === undefined ? `+${xp} XP` : xp > antes ? `mejoras a ${xp} XP` : "(ya lo tenías)"} · ${escHTML(rango())} · ${escHTML(String(xpTotal()))} XP<br><span class="aprende">📚 Qué has aprendido: ${escHTML(n.a)}</span><br><span class="c-dim">Escribe <b>siguiente</b> o pulsa ▶ para continuar.</span></div>`);
  if (rangoAhora !== rangoAntes){ const pr = proximoRango(); pintarHTML(`<div class="ascenso">🎖️ ¡ASCENSO! Ahora eres <b>${escHTML(rangoAhora)}</b>${pr ? `<br><span class="c-dim">Siguiente rango: ${escHTML(pr.nombre)} · te faltan ${escHTML(String(pr.faltan))} XP</span>` : "<br>Has llegado al rango máximo."}</div>`); }
  pedirPersistencia(); recordarCopia();
  if (n.alSuperar) n.alSuperar();
  if (Object.keys(P.hechos).length === MAX) pintarHTML(`<div class="gana">🏆 ¡HAS APAGADO TODOS LOS INCENDIOS DE CLUSTER EN LLAMAS! ${escHTML(String(xpTotal()))} XP · ${escHTML(rango())}<br>Siguiente paso: practícalo en un cluster de verdad (kind o minikube en tu PC, o un EKS de pruebas).</div>`);
  if (typeof document !== "undefined" && $("mapa")) pintarPanel();
}
function comprobar(silencio){
  if (!S || !NIVEL()) return;
  const n = NIVEL();
  if (n.tipo === "pregunta"){ if (!silencio) out("Este nivel es una pregunta: contesta con «responder <valor>».", "c-am"); return; }
  reconciliar();
  if (Array.isArray(n.tareas)){
    const pct = pctTareas(n);
    const ex = P.examen && P.examen.nivel === n.id ? P.examen : null;
    if (n.tiempo && ex){
      const resto = n.tiempo - Math.floor((Date.now() - ex.inicio) / 1000);
      if (ex.cerrado){ if (!silencio) out(`⏰ El examen terminó: nota final ${ex.nota} %. Para volver a hacerlo: «repetir» (vuelve a empezar el tiempo).`, "c-am"); return; }
      if (resto <= 0){
        ex.cerrado = true; ex.nota = pct; guardarPartida();
        out(`⏰ ¡TIEMPO! Se acabaron las ${Math.round(n.tiempo / 3600)} horas. Nota final: ${pct} % ${pct >= 66 ? "→ APROBADO" : "→ no llega al 66 %"}`, pct >= 66 ? "c-ok" : "c-err");
        if (pct >= 66 && premio(n) > (P.hechos[n.id] ?? -1)){ SUPERADO_AHORA = false; superar(); }
        return;
      }
      if (!silencio) out(`⏱ Te quedan ${Math.floor(resto / 3600)} h ${String(Math.floor(resto % 3600 / 60)).padStart(2, "0")} min`, "c-cian");
    }
    if (!silencio){ out(n.tareas.map((x, i) => { let b = false; try { b = x.ok(); } catch(e){} return `${b ? "✅" : "⬜"} ${i + 1}. ${x.t}`; }).join("\n") + `\nNota: ${pct} %  (se aprueba con 66 %)`, pct >= 66 ? "c-ok" : "c-am"); }
    if (pct >= 66 && premio(n) > (P.hechos[n.id] ?? -1)){ SUPERADO_AHORA = false; superar(); }
    else if (!silencio && pct < 66) out("❌ Todavía no llegas al 66 %. Sigue con otra tarea (son independientes).", "c-err");
    return;
  }
  let ok = false; try { ok = n.ok(); } catch(e){ ok = false; }
  if (ok) superar();
  else if (!silencio) out(SUPERADO_AHORA ? "Ya lo superaste: escribe «siguiente»." : "❌ Todavía no. Investiga con get / describe / logs, o pide una «pista».", SUPERADO_AHORA ? "c-dim" : "c-err");
}
function normalizar(s){ return String(s).trim().replace(/^["']|["']$/g, "").replace(/\.$/, "").replace(/^v(?=\d)/i, "").toLowerCase(); }
function responder(valor){
  const n = NIVEL();
  if (n.tipo !== "pregunta"){ out("Este nivel es una misión: arregla el cluster y se supera solo (o escribe «comprobar»).", "c-am"); return; }
  if (!valor){ out("Uso: responder <valor>", "c-am"); return; }
  const bueno = n.resp();
  const ok = n.acepta ? n.acepta(valor) : n.exacta ? valor.trim() === bueno : normalizar(valor) === normalizar(bueno);
  if (ok) superar();
  else {
    out(`❌ «${valor}» no es correcto.`, "c-err");
    if (n.id === 7 && parseInt(valor, 10) > 100) out("   Eso parecen IPs de una subnet. La pregunta es cuántos PODS caben en el NODO (kubectl describe node).", "c-am");
    if (n.exacta && normalizar(valor) === normalizar(bueno)) out("   Casi: aquí importan mayúsculas y minúsculas (es una contraseña).", "c-am");
  }
}
function mapaTexto(){
  let s = "";
  for (let m = 1; m <= MUNDOS.length; m++){
    const ids = NIVELES.filter(n => n && n.mundo === m).map(n => n.id);
    s += `\nMUNDO ${m} · ${MUNDOS[m - 1]}\n  ` + ids.map(i => `${i === P.actual ? "▶" : i in P.hechos ? "✅" : "·"}${String(i).padStart(2, " ")}`).join("  ");
  }
  out(s.trim(), "c-dim");
  out(`${Object.keys(P.hechos).length}/${MAX} superados · ${xpTotal()} XP · ${rango()}   (ir a uno: «nivel N»)`, "c-mag");
}
function ayuda(tema){
  out(`COMANDOS DEL JUEGO
  mision · pista (−20 XP) · comprobar · responder <x> · solucion (nivel a 0 XP)
  siguiente · anterior · nivel <N> · repetir · mapa · chuletas [tema] · progreso · clear
  exportar → copia de tu partida (fichero .json + código) · importar <código> → la recupera, también en otro navegador
  sleep <seg>  → hace avanzar el reloj del cluster (para esperar a que algo arranque)

MIRAR      kubectl get pods|deploy|svc|ep|nodes|ns|cm|secret|hpa|jobs|cronjobs|quota|pdb|netpol|sa|roles|rolebindings|ds|rs|events|all
           [-n NS | -A] [-o wide|yaml|json|name|jsonpath='{…}'] [-l app=x] [-L etiqueta] [--show-labels] [--no-headers]
           kubectl describe <tipo> <nombre> -n NS        kubectl logs <pod>|deploy/<n>|job/<n> [--previous] -n NS
           kubectl get events -n NS     kubectl top nodes|pods     kubectl explain <campo>     kubectl api-resources
CREAR      kubectl create deployment|configmap|secret generic|namespace|job|cronjob|serviceaccount|role|rolebinding|quota …
           kubectl expose deployment <n> --port=80 [--target-port=…] [--type=LoadBalancer]     kubectl run <n> --image=…
           kubectl apply -f -   (abre un editor para escribir YAML)        kubectl autoscale deployment <n> --min --max --cpu=N%
CAMBIAR    kubectl edit <tipo> <n> -n NS   (editor YAML: Ctrl+S guarda, Esc cancela)
           kubectl set image|env|resources|selector …     kubectl scale … --replicas=N     kubectl patch … -p '{…}' [--type=json]
           kubectl label|taint|cordon|uncordon|drain …     kubectl rollout status|history|undo [--to-revision=N]|restart
DENTRO     kubectl exec <pod> -n NS -- <cmd>     kubectl exec -it <pod> -n NS -- sh   (shell; «exit» para salir)
           kubectl run t --rm -it --image=busybox:1.37 -n NS -- nslookup|wget …     kubectl port-forward svc/<n> 8080:80 -n NS
PERMISOS   kubectl auth can-i <verbo> <recurso> -n NS [--as=system:serviceaccount:NS:SA]     kubectl auth whoami
AWS        aws sts get-caller-identity · aws eks describe-cluster|describe-nodegroup|update-nodegroup-config …
           aws ec2 describe-instances|terminate-instances · aws ssm start-session --target <i-…>   (+ --query / --output text)
TUBERÍAS   | grep [-i -v -c] · | wc -l · | head · | tail · | sort · | awk '{print $1}' · | base64 -d        (y ; &&)
CONTEXTO   kubectl config current-context|get-contexts|set-context --current --namespace=NS

Atajos: k = kubectl · kgp, kgd, kgs, kgn, kd, kdp, kl, kex, kaf, ksd… (escribe «alias» para verlos todos) · kubens <ns> fija el namespace · ↑/↓ historial · Tab autocompleta · «kubectl <verbo> --help» trae ejemplos · 📚 Chuletas arriba a la derecha`, "c-dim");
}

/* ---------- panel ---------- */
function claseNivel(i){ return i === P.actual ? "lv act" : i in P.hechos ? (P.hechos[i] >= 100 ? "lv ok oro" : "lv ok") : desbloqueado(i) ? "lv" : "lv cerrado"; }
function pintarPanel(){
  if (!$("mapa")) return;
  const n = NIVEL();
  $("xp").textContent = `${xpTotal()} XP`; $("rango").textContent = rango();
  $("niv").textContent = `${Object.keys(P.hechos).length}/${MAX}`;
  $("prog").style.width = (Object.keys(P.hechos).length / MAX * 100) + "%";
  $("numnivel").textContent = `NIVEL ${n.id} · MUNDO ${n.mundo}: ${MUNDOS[n.mundo - 1].toUpperCase()}`;
  $("titulo").textContent = (n.id in P.hechos ? "✅ " : "") + n.t;
  $("tipo").textContent = n.tipo === "pregunta" ? "PREGUNTA · contesta con: responder <valor>" : "MISIÓN · se supera sola cuando el cluster queda bien";
  $("mision").textContent = n.m;
  if ($("nsnivel")) $("nsnivel").textContent = nsDelNivel(n) ? `📁 -n ${nsDelNivel(n)}` : "📁 sin namespace propio";
  const pr = proximoRango(); $("rango").title = pr ? `Siguiente rango: ${pr.nombre} (faltan ${pr.faltan} XP)` : "Rango máximo";
  const k = P.pistas[n.id] || 0;
  $("pistas").textContent = n.p.slice(0, k).map((x, i) => `💡 ${i + 1}. ${x}`).join("\n");
  $("btnSig").style.display = SUPERADO_AHORA || n.id in P.hechos ? "" : "none";
  // mapa de niveles
  let h = "";
  for (let m = 1; m <= MUNDOS.length; m++){
    h += `<div class="mundo"><div class="mtit">${m} · ${escHTML(MUNDOS[m - 1])}</div>`;
    for (const x of NIVELES.filter(z => z && z.mundo === m)) h += `<button class="${claseNivel(x.id)}" title="${escHTML(x.id + ". " + x.t + (x.id in P.hechos ? " · " + P.hechos[x.id] + " XP" : desbloqueado(x.id) ? "" : " · 🔒 bloqueado"))}" onclick="irANivel(${x.id})">${x.id}</button>`;
    h += `</div>`;
  }
  $("niveles").innerHTML = h;
  // mapa del cluster
  let c = `<div class="leyenda"><span class="pod ok"></span>listo <span class="pod esp"></span>no listo <span class="pod mal"></span>roto <span class="pod sys"></span>sistema</div>`;
  for (const nd of S.nodes){
    const ps = S.pods.filter(p => p.node === nd.name);
    const est = !nd.ready ? '<span class="c-err">NotReady</span>' : nd.terminando ? '<span class="c-am">terminando</span>' : nd.unsched ? '<span class="c-am">SchedulingDisabled</span>' : '<span class="c-ok">Ready</span>';
    c += `<div class="nodo${nd.ready ? "" : " off"}"><b>${escHTML(nd.name.split(".")[0])}</b> <span class="c-dim">${nd.az.slice(-2)}</span> ${est}${nd.taints.length ? ' <span class="c-am">taint</span>' : ""}<br>` +
      ps.map(p => `<span class="pod ${p.ns === "kube-system" ? "sys" : p.listo || p.fase === "Succeeded" ? "ok" : /BackOff|Error|OOM|Err|Config/.test(p.estado) ? "mal" : "esp"}" title="${escHTML(p.ns + "/" + p.name + " · " + p.estado)}"></span>`).join("") + `<span class="c-dim cnt">${ps.length}/${nd.alloc.pods}</span></div>`;
  }
  for (const u of S.uniendo) c += `<div class="nodo off">⏳ nodo nuevo arrancando (${u.az})…</div>`;
  const pend = S.pods.filter(p => !p.node && !p.efimero);
  if (pend.length) c += `<div class="nodo off">Pending: ${pend.map(p => `<span class="pod esp" title="${escHTML(p.ns + "/" + p.name)}"></span>`).join("")}</div>`;
  $("mapa").innerHTML = c;
}

/* ---------- editor (kubectl edit / apply) ---------- */
function abrirEditor(texto, alGuardar, titulo){
  if (typeof document === "undefined" || !document.body || !$("salida")){ if (typeof EDITOR_PRUEBAS !== "undefined") EDITOR_PRUEBAS.push({texto, alGuardar}); return; }
  const capa = document.createElement("div"); capa.className = "capa";
  capa.innerHTML = `<div class="caja"><div class="cab">✏️ ${escHTML(titulo || "editor")}</div><textarea spellcheck="false"></textarea><div class="pie"><span class="c-dim">Ctrl+S guarda · Esc cancela · Tab = 2 espacios</span><span><button data-a="no">Cancelar</button><button data-a="si" class="verde">Guardar</button></span></div></div>`;
  document.body.appendChild(capa);
  const ta = capa.querySelector("textarea"); ta.value = texto; ta.focus(); ta.setSelectionRange(0, 0); ta.scrollTop = 0;
  const cerrar = guardar => { const v = ta.value; capa.remove(); $("cmd").focus(); if (guardar){ alGuardar(v); pintarPanel(); comprobar(true); } else out("Edit cancelled, no changes made.", "c-dim"); };
  capa.querySelector('[data-a="si"]').onclick = () => cerrar(true);
  capa.querySelector('[data-a="no"]').onclick = () => cerrar(false);
  ta.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s"){ e.preventDefault(); cerrar(true); }
    else if (e.key === "Escape"){ e.preventDefault(); cerrar(false); }
    else if (e.key === "Tab"){ e.preventDefault(); const s = ta.selectionStart; ta.value = ta.value.slice(0, s) + "  " + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 2; }
  });
}

/* ---------- chuletas: panel a la derecha, de arriba abajo, con buscador ---------- */
const nombrePestana = n => n.replace(/^CHULETAS?-?/, "").replace(/\.md$/, "").replace(/-/g, " ") || "ÍNDICE";
// minúsculas y sin tildes, letra a letra (así las posiciones del texto normalizado coinciden con las del original)
const normal1 = c => { const m = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); return m.length === c.length ? m : c.toLowerCase().length === c.length ? c.toLowerCase() : c; };
const normalizarBusqueda = s => Array.from(String(s), normal1).join("");
const PROGRAMAS = /^(kubectl|k|aws|kubens|alias|unalias|export|nerdctl|ctr|crictl|chroot|nsenter|iptables-save|iptables|systemctl|journalctl|sudo|cat|echo|curl|wget|nslookup|ls|ps|grep|head|tail|base64|sleep|for|while|until|do|done|if|then|fi|helm|eksctl|kind|minikube|watch|xargs|wc|sort|awk|sed|cut|jq|uniq|tr|kgp|kgpa|kga)$/;
// separa «comando   # comentario» (o una línea que es solo comentario)
function partirComentario(l){
  const m = l.match(/^(\s*)(#(?!!).*)$/); if (m) return {c:m[1], cm:m[2]};
  const k = l.search(/\s{2,}#(\s|$)/); if (k >= 0) return {c:l.slice(0, k), cm:l.slice(k).trim()};
  return {c:l, cm:""};
}
// colorea una línea de código palabra a palabra; cada palabra va en un <span class="tk"> que no se parte al bajar de línea
function colorear(c, lang){
  const piezas = c.match(/<[^<>\n]{1,48}>|\s+|[^\s<]+(?:<[^<>\n]{1,48}>[^\s<]*)*|</g) || [];
  let h = "", programa = true, primera = true;
  for (const t of piezas){
    if (/^\s+$/.test(t)){ h += t; continue; }
    let x = escHTML(t);
    if (lang === "yaml"){ if (primera) x = x.replace(/^(-?)([\w.\/"'-]+)(:)$/, '$1<span class="k">$2</span>$3').replace(/^([\w.\/"'-]+)(:)$/, '<span class="k">$1</span>$2'); }
    else if (programa && PROGRAMAS.test(t)) x = `<span class="pr">${x}</span>`;
    else if (/^--?[A-Za-z]/.test(t)) x = x.replace(/^(--?[A-Za-z][\w.-]*)/, '<span class="fl">$1</span>');
    x = x.replace(/&lt;[^&<>]{1,48}?&gt;/g, '<span class="ph">$&</span>');
    h += t.length > 40 ? x : `<span class="tk">${x}</span>`;      // las muy largas sí pueden partirse
    programa = ["|", "&&", "||", ";", "sudo", "xargs", "watch", "do", "then", "$("].includes(t); primera = primera && t === "-";
  }
  return h;
}
// Markdown → HTML. «info» recoge los bloques que se pueden buscar (con su sección) y la lista de secciones.
function mdAHtml(md, info){
  info = info || {}; const bloques = info.bloques = [], secciones = info.secciones = [];
  const lineas = md.replace(/\r/g, "").split("\n"); let h = "", enCodigo = false, lang = "", codigo = [], enTabla = false, enLista = false, enSec = false, sec = "", sub = "";
  const plano = s => s.replace(/`([^`]+)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1$2").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1");
  const inline = s => escHTML(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, t, u) => /^https?:/.test(u) ? `<a href="${u}" target="_blank" rel="noopener">${t}</a>` : t)
    .replace(/\b(CHULETA-[A-Z]+(?:-[A-Z]+)*)(\.md)?\b/g, (m, n) => typeof CHULETAS !== "undefined" && CHULETAS[n + ".md"] ? `<a href="#" class="ir" data-ir="${n}.md">${m}</a>` : m);
  const b = txt => { bloques.push({txt, norm:normalizarBusqueda(txt), sec, sub}); return bloques.length - 1; };
  const cerrarTabla = () => { if (enTabla){ h += "</table></div>"; enTabla = false; } };
  const cerrarLista = () => { if (enLista){ h += "</ul>"; enLista = false; } };
  const codigoHtml = () => {
    const partes = codigo.map(partirComentario);
    const ancho = Math.min(60, Math.max(0, ...partes.filter(p => p.cm && p.c.trim()).map(p => p.c.trimEnd().length)));
    return `<pre class="cod" style="--colw:${ancho}ch">` + partes.map(p => {
      if (!p.c.trim() && !p.cm) return '<div class="ln"> </div>';
      const t = (p.c.trim() + " " + p.cm).trim();
      return `<div class="ln${p.c.trim() ? "" : " solo"}" data-b="${b(t)}">${p.c.trim() ? `<span class="c">${colorear(p.c.trimEnd(), lang)}</span>` : (p.c ? `<span class="sang">${p.c}</span>` : "")}${p.cm ? `<span class="cm">${escHTML(p.cm)}</span>` : ""}</div>`;
    }).join("") + "</pre>";
  };
  for (const l of lineas){
    if (l.trim().startsWith("```")){
      if (enCodigo){ h += codigoHtml(); codigo = []; enCodigo = false; } else { cerrarTabla(); cerrarLista(); enCodigo = true; lang = l.trim().slice(3).trim(); }
      continue;
    }
    if (enCodigo){ codigo.push(l); continue; }
    if (/^\s*\|.*\|\s*$/.test(l)){
      if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) continue;
      const celdas = l.trim().slice(1, -1).split("|").map(x => x.trim());
      const k = b(celdas.map(plano).join(" · "));
      if (!enTabla){ cerrarLista(); h += `<div class="tabla"><table><tr data-b="${k}">${celdas.map(x => `<th>${inline(x)}</th>`).join("")}</tr>`; enTabla = true; }
      else h += `<tr data-b="${k}">${celdas.map(x => `<td>${inline(x)}</td>`).join("")}</tr>`;
      continue;
    }
    cerrarTabla();
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))){
      cerrarLista(); const n = m[1].length, txt = plano(m[2]);
      if (n === 2){ if (enSec) h += "</div></section>"; sec = txt; sub = ""; secciones.push({titulo:txt, subs:[]}); enSec = true;
        h += `<section class="sec" data-sec="${secciones.length - 1}"><h3 class="t2" data-b="${b(txt)}">${inline(m[2])}</h3><div class="cuerpo">`; continue; }
      if (n >= 3){ sub = txt; if (secciones.length) secciones[secciones.length - 1].subs.push(txt); h += `<h4 class="t3" data-b="${b(txt)}">${inline(m[2])}</h4>`; continue; }
      h += `<h2 class="t1" data-b="${b(txt)}">${inline(m[2])}</h2>`; continue;
    }
    if ((m = l.match(/^\s*[-*]\s+(.*)$/)) || (m = l.match(/^\s*\d+\.\s+(.*)$/))){ if (!enLista){ h += "<ul>"; enLista = true; } h += `<li data-b="${b(plano(m[1]))}">${inline(m[1])}</li>`; continue; }
    cerrarLista();
    if ((m = l.match(/^>\s?(.*)$/))){ h += `<blockquote data-b="${b(plano(m[1]))}">${inline(m[1])}</blockquote>`; continue; }
    if (/^---+\s*$/.test(l)){ h += "<hr>"; continue; }
    if (l.trim()) h += `<p data-b="${b(plano(l))}">${inline(l)}</p>`;
  }
  cerrarTabla(); cerrarLista(); if (enCodigo) h += codigoHtml(); if (enSec) h += "</div></section>";
  return h;
}
// estado del panel; lo que se recuerda entre visitas va a localStorage (si el navegador lo deja)
const CHU = {datos:null, abierta:false, actual:null, consulta:"", modo:"hoja", scroll:{}, ancho:0};
try { const g = JSON.parse(localStorage.getItem("cel-chuletas") || "{}");
  if (typeof g.abierta === "boolean") CHU.abierta = g.abierta; if (typeof g.actual === "string") CHU.actual = g.actual; if (entero(g.ancho, 0, 10000) !== undefined) CHU.ancho = g.ancho; } catch(e){}
function guardarChu(){ try { localStorage.setItem("cel-chuletas", JSON.stringify({abierta:CHU.abierta, actual:CHU.actual, ancho:CHU.ancho})); } catch(e){} }
function datosChuletas(){
  if (!CHU.datos){ CHU.datos = {}; for (const n of Object.keys(CHULETAS)){ const info = {}; CHU.datos[n] = {html:mdAHtml(CHULETAS[n], info), ...info}; } }
  return CHU.datos;
}
function buscarChuletas(q){
  const pal = normalizarBusqueda(q).split(/\s+/).filter(Boolean); if (!pal.length) return [];
  const r = [];
  for (const [n, d] of Object.entries(datosChuletas())) d.bloques.forEach((x, k) => { if (pal.every(p => x.norm.includes(p))) r.push({n, k, x}); });
  return r;
}
// resalta las palabras buscadas en el texto visible (sin tocar etiquetas)
function marcarTexto(raiz, q){
  const pal = normalizarBusqueda(q).split(/\s+/).filter(p => p.length > 1); if (!pal.length) return;
  const re = new RegExp(pal.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT); const nodos = []; while (w.nextNode()) nodos.push(w.currentNode);
  for (const nd of nodos){
    const t = nd.nodeValue, nt = normalizarBusqueda(t); let m, i = 0, frag = null; re.lastIndex = 0;
    while ((m = re.exec(nt))){ frag = frag || document.createDocumentFragment(); frag.append(t.slice(i, m.index)); const mk = document.createElement("mark"); mk.textContent = t.slice(m.index, m.index + m[0].length); frag.append(mk); i = m.index + m[0].length; }
    if (frag){ frag.append(t.slice(i)); nd.replaceWith(frag); }
  }
}
function fragmento(txt, q){
  const pal = normalizarBusqueda(q).split(/\s+/).filter(Boolean); const nt = normalizarBusqueda(txt); const i = Math.max(0, nt.indexOf(pal[0]));
  const ini = Math.max(0, i - 50), fin = Math.min(txt.length, i + 110);
  const d = document.createElement("span"); d.textContent = (ini ? "…" : "") + txt.slice(ini, fin) + (fin < txt.length ? "…" : ""); marcarTexto(d, q); return d.innerHTML;
}
function pintarChuletas(){
  const p = $("chuletas"); if (!p) return;
  const datos = datosChuletas(), nombres = Object.keys(datos), md = p.querySelector(".md");
  const res = CHU.consulta.trim() ? buscarChuletas(CHU.consulta) : null;
  const cuenta = n => res ? res.filter(r => r.n === n).length : 0;
  p.querySelector(".pestanas").innerHTML = nombres.map(n => `<button class="${n === CHU.actual && !(res && CHU.modo === "resultados") ? "act" : ""}${res && !cuenta(n) ? " vacia" : ""}" data-n="${escHTML(n)}">${escHTML(nombrePestana(n))}${res ? ` <span class="ch-cuenta">${cuenta(n)}</span>` : ""}</button>`).join("");
  p.querySelector(".ch-n").textContent = res ? `${res.length} resultado${res.length === 1 ? "" : "s"}` : "";
  const toc = p.querySelector(".ch-toc");
  if (res && CHU.modo === "resultados"){
    toc.innerHTML = "";
    if (!res.length){ md.innerHTML = `<p class="ch-vacio">No hay nada con «${escHTML(CHU.consulta)}». Prueba con otra palabra: da igual con o sin tildes y en mayúsculas o minúsculas (p. ej.: <code>drain</code>, <code>pending</code>, <code>secret</code>).</p>`; return; }
    let h = "", ult = null;
    for (const r of res.slice(0, 250)){
      if (r.n !== ult){ h += `<h3 class="ch-grupo">${escHTML(nombrePestana(r.n))} <span>${cuenta(r.n)}</span></h3>`; ult = r.n; }
      h += `<button class="ch-res" data-n="${escHTML(r.n)}" data-k="${r.k}"><span class="ch-donde">${escHTML([r.x.sec, r.x.sub].filter(Boolean).join(" › ") || "Introducción")}</span><span class="ch-txt">${fragmento(r.x.txt, CHU.consulta)}</span></button>`;
    }
    md.innerHTML = h + (res.length > 250 ? `<p class="ch-vacio">… y ${res.length - 250} más: añade otra palabra para afinar.</p>` : ""); md.scrollTop = 0; return;
  }
  const d = datos[CHU.actual];
  md.innerHTML = (res ? `<div class="ch-volver"><button data-a="volver">← ${res.length} resultado${res.length === 1 ? "" : "s"} de «${escHTML(CHU.consulta)}»</button><button data-a="limpiar">✕ quitar la búsqueda</button></div>` : "")
    + d.html;
  if (res) marcarTexto(md, CHU.consulta);
  toc.innerHTML = `<div class="ch-toc-tit">${escHTML(nombrePestana(CHU.actual))}</div>` + d.secciones.map((s, i) => `<a href="#" data-sec="${i}">${escHTML(s.titulo)}</a>`).join("");
  md.scrollTop = CHU.scroll[CHU.actual] || 0; espiarSeccion();
}
function irABloque(k){
  const p = $("chuletas"); const el = p && p.querySelector(`.md [data-b="${k}"]`); if (!el) return;
  el.scrollIntoView({block:"center"}); el.classList.add("ch-flash"); setTimeout(() => el.classList.remove("ch-flash"), 1800);
}
function espiarSeccion(){   // marca en el índice la sección que se está leyendo
  const p = $("chuletas"); if (!p) return; const md = p.querySelector(".md"); let act = -1;
  for (const s of md.querySelectorAll(".sec")) if (s.offsetTop - md.offsetTop <= md.scrollTop + 40) act = +s.dataset.sec;
  p.querySelectorAll(".ch-toc a").forEach(a => a.classList.toggle("act", +a.dataset.sec === act));
}
function abrirChuletas(cual){
  if (typeof document === "undefined" || !$("salida")) return;
  const nombres = Object.keys(CHULETAS);
  if (!nombres.length){ out("(esta copia del juego no trae chuletas)", "c-am"); return; }
  if (cual){ const n = nombres.find(x => normalizarBusqueda(x).includes(normalizarBusqueda(cual))); if (n){ CHU.actual = n; CHU.modo = "hoja"; } }
  if (!nombres.includes(CHU.actual)) CHU.actual = nombres[0];
  let p = $("chuletas");
  if (!p){
    p = document.createElement("div"); p.id = "chuletas"; p.className = "capa chuletas";
    p.innerHTML = `<div class="ch-borde" title="Arrastra para cambiar el ancho"></div>
      <div class="ch-cab"><b>📚 Chuletas</b><label class="ch-busca"><input type="search" placeholder="Buscar en las 9 chuletas: drain, OOMKilled, secret…" aria-label="Buscar en las chuletas"><span class="ch-n"></span></label><button data-a="x" title="Cerrar (Esc)">✕</button></div>
      <div class="pestanas"></div><div class="ch-cuerpo"><nav class="ch-toc"></nav><div class="md"></div></div>`;
    document.body.appendChild(p);
    const input = p.querySelector("input"); let t = null;
    input.value = CHU.consulta;
    input.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { CHU.consulta = input.value; CHU.modo = CHU.consulta.trim() ? "resultados" : "hoja"; pintarChuletas(); }, 120); });
    input.addEventListener("keydown", e => {
      if (e.key === "Enter"){ const r = p.querySelector(".ch-res"); if (r) r.click(); }
      if (e.key === "Escape" && input.value){ e.preventDefault(); e.stopPropagation(); input.value = ""; CHU.consulta = ""; CHU.modo = "hoja"; pintarChuletas(); }
    });
    p.addEventListener("click", e => {
      const el = e.target.closest("button, a"); if (!el) return;
      const md = p.querySelector(".md");
      if (el.dataset.a === "x"){ cerrarChuletas(); return; }
      if (el.dataset.n !== undefined && el.closest(".pestanas")){ CHU.scroll[CHU.actual] = md.scrollTop; CHU.actual = el.dataset.n; CHU.modo = "hoja"; guardarChu(); pintarChuletas(); return; }
      if (el.classList.contains("ch-res")){ CHU.actual = el.dataset.n; CHU.modo = "hoja"; CHU.scroll[CHU.actual] = 0; guardarChu(); pintarChuletas(); irABloque(el.dataset.k); return; }
      if (el.dataset.a === "volver"){ CHU.scroll[CHU.actual] = md.scrollTop; CHU.modo = "resultados"; pintarChuletas(); return; }
      if (el.dataset.a === "limpiar"){ input.value = ""; CHU.consulta = ""; CHU.modo = "hoja"; CHU.scroll[CHU.actual] = md.scrollTop; pintarChuletas(); return; }
      if (el.dataset.ir){ e.preventDefault(); CHU.scroll[CHU.actual] = md.scrollTop; CHU.actual = el.dataset.ir; CHU.modo = "hoja"; CHU.scroll[CHU.actual] = 0; guardarChu(); pintarChuletas(); return; }
      if (el.dataset.sec !== undefined && el.closest(".ch-toc")){ e.preventDefault(); const s = md.querySelector(`.sec[data-sec="${el.dataset.sec}"]`); if (s) md.scrollTop = s.offsetTop - md.offsetTop - 4; return; }
    });
    p.querySelector(".md").addEventListener("scroll", espiarSeccion);
    // cambiar el ancho arrastrando el borde izquierdo
    p.querySelector(".ch-borde").addEventListener("mousedown", e => {
      e.preventDefault(); document.body.classList.add("ch-arrastrando");
      const mover = ev => { CHU.ancho = Math.round(Math.min(window.innerWidth - 480, Math.max(320, window.innerWidth - ev.clientX))); document.documentElement.style.setProperty("--ancho-chu", CHU.ancho + "px"); };
      const soltar = () => { document.removeEventListener("mousemove", mover); document.removeEventListener("mouseup", soltar); document.body.classList.remove("ch-arrastrando"); guardarChu(); };
      document.addEventListener("mousemove", mover); document.addEventListener("mouseup", soltar);
    });
    document.addEventListener("keydown", escChuletas);
  }
  if (CHU.ancho) document.documentElement.style.setProperty("--ancho-chu", CHU.ancho + "px");
  document.body.classList.add("con-chuletas"); const bt = $("btnChuletas"); if (bt) bt.classList.add("act");
  CHU.abierta = true; guardarChu(); pintarChuletas();
}
function escChuletas(e){ if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".capa:not(.chuletas)")) cerrarChuletas(); }
function cerrarChuletas(){
  const p = $("chuletas");
  if (p){ CHU.scroll[CHU.actual] = p.querySelector(".md").scrollTop; p.remove(); }
  document.removeEventListener("keydown", escChuletas);
  document.body.classList.remove("con-chuletas"); const bt = $("btnChuletas"); if (bt) bt.classList.remove("act");
  CHU.abierta = false; guardarChu(); const c = $("cmd"); if (c) c.focus({preventScroll:true});
}
function alternarChuletas(){ if ($("chuletas")) cerrarChuletas(); else abrirChuletas(); }

/* ---------- arranque ---------- */
function bienvenida(estado){
  pintarHTML(`<pre class="logo">
  ██████╗██╗     ██╗   ██╗███████╗████████╗███████╗██████╗
 ██╔════╝██║     ██║   ██║██╔════╝╚══██╔══╝██╔════╝██╔══██╗
 ██║     ██║     ██║   ██║███████╗   ██║   █████╗  ██████╔╝
 ██║     ██║     ██║   ██║╚════██║   ██║   ██╔══╝  ██╔══██╗
 ╚██████╗███████╗╚██████╔╝███████║   ██║   ███████╗██║  ██║
  ╚═════╝╚══════╝ ╚═════╝ ╚══════╝   ╚═╝   ╚══════╝╚═╝  ╚═╝
 ███████╗███╗   ██╗   ██╗     ██╗      █████╗ ███╗   ███╗ █████╗ ███████╗
 ██╔════╝████╗  ██║   ██║     ██║     ██╔══██╗████╗ ████║██╔══██╗██╔════╝
 █████╗  ██╔██╗ ██║   ██║     ██║     ███████║██╔████╔██║███████║███████╗
 ██╔══╝  ██║╚██╗██║   ██║     ██║     ██╔══██║██║╚██╔╝██║██╔══██║╚════██║
 ███████╗██║ ╚████║   ███████╗███████╗██║  ██║██║ ╚═╝ ██║██║  ██║███████║
 ╚══════╝╚═╝  ╚═══╝   ╚══════╝╚══════╝╚═╝  ╚═╝╚═╝     ╚═╝╚═╝  ╚═╝╚══════╝  v${VERSION_JUEGO}</pre>`);
  out(`Cluster simulado «eks-juego» · cuenta de laboratorio · Kubernetes ${K8S_MINOR} · 1 nodo t3.medium.
76 niveles en 10 mundos, de «¿cómo se llama este Pod?» a mirar los cgroups por dentro. Todos los niveles están abiertos: lo recomendable es ir en orden, pero si ya sabes lo básico puedes empezar por el Mundo 2 («nivel 14») o saltar a donde quieras. Es un simulador: después, practícalo en un cluster real (kind, Killercoda o un EKS de pruebas). Los comandos son los REALES de kubectl y aws: lo que aprendas aquí vale en EKS.
«help» = comandos · «mapa» = niveles · 📚 Chuletas arriba · ↑/↓ historial · Tab autocompleta.`, "c-dim");
  if (estado === "migrada") out("Partida anterior migrada: tus niveles superados se conservan con la nueva numeración (ahora hay 6 niveles nuevos al principio).", "c-am");
  if (estado === "ok" && Object.keys(P.hechos).length) out(`Partida recuperada: ${Object.keys(P.hechos).length}/${MAX} niveles · ${xpTotal()} XP. (El cluster se regenera al entrar en cada nivel.)`, "c-dim");
}
function arrancarUI(){
  const estado = cargarPartida();
  clusterNuevo();
  bienvenida(estado);
  irA(P.actual || 1);
  const inp = $("cmd"); const hist = []; let hi = 0;
  // en escritorio, el cursor ya en la terminal; en móvil no (el foco bajaría la página hasta el final y abriría el teclado)
  try { if (window.matchMedia && window.matchMedia("(min-width: 821px)").matches) inp.focus({preventScroll:true}); } catch(e){}
  inp.addEventListener("keydown", e => {
    if (e.key === "Enter"){
      const v = inp.value; inp.value = ""; if (v.trim()){ hist.push(v); hi = hist.length; }
      if (!MODO) pintarSalida("$ " + v, "c-cian");
      try { ejecutarLinea(v); } catch(ex){ out("error interno del simulador: " + ex.message, "c-err"); console.error(ex); }
      pintarPanel(); comprobar(true);
    } else if (e.key === "ArrowUp"){ if (hi > 0){ hi--; inp.value = hist[hi]; } e.preventDefault(); }
    else if (e.key === "ArrowDown"){ if (hi < hist.length - 1){ hi++; inp.value = hist[hi]; } else { hi = hist.length; inp.value = ""; } e.preventDefault(); }
    else if (e.key === "Tab"){ e.preventDefault(); autocompletar(inp); }
    else if (e.key === "l" && e.ctrlKey){ e.preventDefault(); $("salida").innerHTML = ""; }
    else if (e.key === "c" && e.ctrlKey && !window.getSelection().toString()){ e.preventDefault(); if (MODO){ out("^C", "c-dim"); } else { pintarSalida("$ " + inp.value + "^C", "c-dim"); inp.value = ""; } }
  });
  document.addEventListener("click", e => { if (!window.getSelection().toString() && !e.target.closest(".capa") && !["BUTTON","A","TEXTAREA","INPUT"].includes(e.target.tagName)) inp.focus(); });
  setInterval(() => { reconciliar(); pintarPanel(); comprobar(true); }, 2000);
  try { if (CHU.abierta && window.matchMedia("(min-width: 821px)").matches) abrirChuletas(); } catch(e){}
}
const PALABRAS = ["kubectl","kubens","alias","get","describe","logs","create","deployment","configmap","secret","generic","namespace","job","cronjob","serviceaccount","role","rolebinding","expose","set","image","env","resources","selector","scale","autoscale","rollout","status","history","undo","restart","edit","apply","patch","label","taint","cordon","uncordon","drain","delete","exec","run","port-forward","top","explain","config","current-context","set-context","auth","can-i","whoami","nodes","pods","deploy","svc","service","endpoints","events","hpa","jobs","cronjobs","quota","resourcequota","pdb","networkpolicy","sa","roles","rolebindings","ds","rs","all","--namespace=","--replicas=","--image=","--port=","--target-port=","--type=LoadBalancer","--ignore-daemonsets","--delete-emptydir-data","--from-literal=","--limits=memory=","--requests=cpu=","--requests=memory=","--previous","--show-labels","--no-headers","--overwrite","--to-revision=","--cpu-percent=","--min=","--max=","--schedule=","--verb=","--resource=","--role=","--clusterrole=","--serviceaccount=","--as=system:serviceaccount:","--current","--rm","-it","--type=json","-o","yaml","wide","jsonpath=","aws","eks","ec2","ssm","sts","get-caller-identity","describe-cluster","describe-nodegroup","update-nodegroup-config","describe-instances","terminate-instances","start-session","--cluster-name","eks-juego","--nodegroup-name","ng-juego","--scaling-config","minSize=1,maxSize=2,desiredSize=2","--instance-ids","--target","--query","--output","text","responder","pista","comprobar","mision","siguiente","solucion","mapa","chuletas","nivel","repetir","busybox:1.37","nginx:1.27-alpine","nginx:1.28-alpine","kube-system","coredns","nslookup","wget","-qO-"];
function autocompletar(inp){
  const v = inp.value; const partes = v.split(" "); const ult = partes.pop(); if (!ult) return;
  const nombres = [...S.pods.map(p => p.name), ...S.nodes.map(n => n.name), ...S.nodes.map(n => n.id), ...S.objs.map(o => o.metadata.name), ...Object.keys(S.ns), ...Object.keys(S.ns).map(n => "-n " + n)];
  const base = ult.includes("/") ? ult.split("/")[0] + "/" : "";
  const cand = [...new Set([...PALABRAS, ...nombres, ...nombres.map(n => base + n)])].filter(w => w.startsWith(ult) && w !== ult);
  if (cand.length === 1){ partes.push(cand[0]); inp.value = partes.join(" ") + (/[=:\/]$/.test(cand[0]) ? "" : " "); }
  else if (cand.length > 1){
    let comun = cand[0]; for (const c of cand) while (!c.startsWith(comun)) comun = comun.slice(0, -1);
    if (comun.length > ult.length){ partes.push(comun); inp.value = partes.join(" "); } else out(cand.slice(0, 30).join("   "), "c-dim");
  }
}
