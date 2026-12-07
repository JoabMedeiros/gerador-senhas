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