const ITERACOES = 600000;

function gerarBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

async function derivarChave(senha, sal) {
  const material = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: sal, iterations: ITERACOES, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function criptografar(chave, dados) {
  const iv = gerarBytes(12);
  const texto = new TextEncoder().encode(JSON.stringify(dados));
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, texto);
  return { iv: Array.from(iv), dados: Array.from(new Uint8Array(cifrado)) };
}

async function descriptografar(chave, pacote) {
  const texto = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(pacote.iv) },
    chave,
    new Uint8Array(pacote.dados)
  );
  return JSON.parse(new TextDecoder().decode(texto));
}

const BANCO = "cofre-db";

function abrirBanco() {
  return new Promise((ok, erro) => {
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("cofre");
    req.onsuccess = () => ok(req.result);
    req.onerror = () => erro(req.error);
  });
}

async function salvarNoBanco(nome, valor) {
  const db = await abrirBanco();
  return new Promise((ok, erro) => {
    const tx = db.transaction("cofre", "readwrite");
    tx.objectStore("cofre").put(valor, nome);
    tx.oncomplete = () => ok();
    tx.onerror = () => erro(tx.error);
  });
}

async function lerDoBanco(nome) {
  const db = await abrirBanco();
  return new Promise((ok, erro) => {
    const req = db.transaction("cofre").objectStore("cofre").get(nome);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => erro(req.error);
  });
}

let chaveAtual = null;
let salAtual = null;
let senhas = [];

function mostrarTela(id) {
  document.querySelectorAll(".tela").forEach(t => t.classList.add("oculta"));
  document.getElementById(id).classList.remove("oculta");
}

async function salvarCofre() {
  const pacote = await criptografar(chaveAtual, senhas);
  await salvarNoBanco("principal", { sal: Array.from(salAtual), pacote });
}

function desenharLista() {
  const lista = document.getElementById("lista");
  const filtro = document.getElementById("busca").value.toLowerCase();
  lista.innerHTML = "";
  senhas.forEach((item, i) => {
    if (!item.site.toLowerCase().includes(filtro)) return;
    const li = document.createElement("li");
    const texto = document.createElement("span");
    texto.textContent = item.site + " - " + item.usuario;
    const btnCopiar = document.createElement("button");
    btnCopiar.textContent = "Copiar";
    btnCopiar.addEventListener("click", () => copiarSenha(item.senha));
    const btnEditar = document.createElement("button");
    btnEditar.textContent = "Editar";
    btnEditar.addEventListener("click", () => abrirEditor(i));
    li.append(texto, btnCopiar, btnEditar);
    lista.appendChild(li);
  });
}

function abrirCofre() {
  mostrarTela("tela-cofre");
  desenharLista();
}

document.getElementById("btn-criar").addEventListener("click", async () => {
  const s1 = document.getElementById("mestra-nova").value;
  const s2 = document.getElementById("mestra-confirma").value;
  if (s1.length < 8) return alert("Use pelo menos 8 caracteres.");
  if (s1 !== s2) return alert("As senhas não conferem.");
  salAtual = gerarBytes(16);
  chaveAtual = await derivarChave(s1, salAtual);
  senhas = [];
  await salvarCofre();
  document.getElementById("mestra-nova").value = "";
  document.getElementById("mestra-confirma").value = "";
  abrirCofre();
});

document.getElementById("btn-desbloquear").addEventListener("click", async () => {
  const campo = document.getElementById("mestra");
  const salvo = await lerDoBanco("principal");
  salAtual = new Uint8Array(salvo.sal);
  try {
    const chave = await derivarChave(campo.value, salAtual);
    senhas = await descriptografar(chave, salvo.pacote);
    chaveAtual = chave;
  } catch {
    return alert("Senha incorreta.");
  }
  campo.value = "";
  abrirCofre();
});

document.getElementById("btn-travar").addEventListener("click", () => {
  chaveAtual = null;
  senhas = [];
  mostrarTela("tela-desbloquear");
});

async function iniciar() {
  const salvo = await lerDoBanco("principal");
  mostrarTela(salvo ? "tela-desbloquear" : "tela-criar");
}

let editando = null;

function abrirEditor(indice) {
  editando = indice;
  const item = indice === null ? { site: "", usuario: "", senha: "" } : senhas[indice];
  document.getElementById("campo-site").value = item.site;
  document.getElementById("campo-usuario").value = item.usuario;
  document.getElementById("campo-senha").value = item.senha;
  document.getElementById("btn-excluir").classList.toggle("oculta", indice === null);
  mostrarTela("tela-editar");
}

async function copiarSenha(senha) {
  await navigator.clipboard.writeText(senha);
  setTimeout(() => navigator.clipboard.writeText(""), 20000);
}

document.getElementById("busca").addEventListener("input", desenharLista);
document.getElementById("btn-adicionar").addEventListener("click", () => abrirEditor(null));
document.getElementById("btn-cancelar").addEventListener("click", abrirCofre);

document.getElementById("btn-salvar").addEventListener("click", async () => {
  const item = {
    site: document.getElementById("campo-site").value.trim(),
    usuario: document.getElementById("campo-usuario").value.trim(),
    senha: document.getElementById("campo-senha").value
  };
  if (!item.site || !item.senha) return alert("Preencha o site e a senha.");
  if (editando === null) senhas.push(item);
  else senhas[editando] = item;
  await salvarCofre();
  abrirCofre();
});

document.getElementById("btn-excluir").addEventListener("click", async () => {
  if (!confirm("Excluir esta senha?")) return;
  senhas.splice(editando, 1);
  await salvarCofre();
  abrirCofre();
});

function enterClica(idCampo, idBotao) {
  document.getElementById(idCampo).addEventListener("keydown", (e) => {
    if (e.key === "Enter") document.getElementById(idBotao).click();
  });
}

enterClica("mestra", "btn-desbloquear");
enterClica("mestra-confirma", "btn-criar");
enterClica("campo-senha", "btn-salvar");

// ---------- Gerador de senhas ----------
const CARACTERES = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_";

function gerarSenha(tamanho = 20) {
  const limite = 256 - (256 % CARACTERES.length);
  let senha = "";
  while (senha.length < tamanho) {
    const byte = gerarBytes(1)[0];
    if (byte < limite) senha += CARACTERES[byte % CARACTERES.length];
  }
  return senha;
}

const campoTamanho = document.createElement("input");
campoTamanho.type = "number";
campoTamanho.min = 8;
campoTamanho.max = 64;
campoTamanho.value = 20;
campoTamanho.title = "Tamanho da senha";

const btnGerar = document.createElement("button");
btnGerar.textContent = "Gerar senha forte";
btnGerar.addEventListener("click", () => {
  const tamanho = Math.min(64, Math.max(8, Number(campoTamanho.value) || 20));
  document.getElementById("campo-senha").value = gerarSenha(tamanho);
});
document.getElementById("campo-senha").after(campoTamanho, btnGerar);

// ---------- Bloqueio automático ----------
const MINUTOS_BLOQUEIO = 5;
let timerBloqueio;

function reiniciarTimer() {
  clearTimeout(timerBloqueio);
  timerBloqueio = setTimeout(() => {
    if (chaveAtual) document.getElementById("btn-travar").click();
  }, MINUTOS_BLOQUEIO * 60 * 1000);
}

["click", "keydown", "mousemove", "touchstart"].forEach(evento =>
  document.addEventListener(evento, reiniciarTimer)
);
reiniciarTimer();

// ---------- Backup ----------
async function exportarCofre() {
  const registro = await lerDoBanco("principal");
  if (!registro) return alert("Não há cofre para exportar.");
  const texto = JSON.stringify(registro);
  const arquivo = new Blob([texto], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(arquivo);
  link.download = "cofre-" + new Date().toISOString().slice(0, 10) + ".cofre";
  link.click();
  URL.revokeObjectURL(link.href);
}

async function importarCofre(arquivo) {
  try {
    const registro = JSON.parse(await arquivo.text());
    if (!Array.isArray(registro.sal) || !registro.pacote || !Array.isArray(registro.pacote.iv)) {
      return alert("Arquivo inválido.");
    }
    if (!confirm("Isso vai SUBSTITUIR o cofre atual. Continuar?")) return;
    await salvarNoBanco("principal", registro);
    alert("Cofre importado. Digite a senha mestra dele.");
    location.reload();
  } catch {
    alert("Não foi possível ler o arquivo.");
  }
}

const btnExportar = document.createElement("button");
btnExportar.textContent = "Exportar backup";
btnExportar.addEventListener("click", exportarCofre);

const seletorArquivo = document.createElement("input");
seletorArquivo.type = "file";
seletorArquivo.accept = ".cofre";
seletorArquivo.classList.add("oculta");
seletorArquivo.addEventListener("change", () => {
  if (seletorArquivo.files[0]) importarCofre(seletorArquivo.files[0]);
  seletorArquivo.value = "";
});

const btnImportar = document.createElement("button");
btnImportar.textContent = "Importar backup";
btnImportar.addEventListener("click", () => seletorArquivo.click());

document.getElementById("tela-cofre").append(btnExportar, btnImportar, seletorArquivo);

iniciar();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");