/* Página inicial: campo "Código da TV".
 * Reconhece o sistema pelo formato do código que o app mostra na TV e abre
 * Adicionar lista já preenchido (?codigo=, lido por tv-prefill.js e
 * roku-prefill.js). Não envia nada a servidor nenhum. */
(() => {
  'use strict';
  const form = document.querySelector('.ah-code');
  const input = document.getElementById('homeCode');
  const hint = document.getElementById('homeCodeHint');
  if (!form || !input || !hint) return;

  const DEFAULT = hint.textContent;
  const TVS = [
    { prefix: 'ROKU', name: 'TV Roku reconhecida.', pattern: /^ROKU-[A-Z0-9]{8}-[A-Z0-9]{8}$/, length: 22 },
    { prefix: 'IOS', name: 'iPhone ou iPad reconhecido.', pattern: /^IOS-[0-9A-F]{12}$/, length: 16 },
    { prefix: 'LG', name: 'TV LG reconhecida.', pattern: /^LG-[0-9A-F]{12}$/, length: 15 },
    { prefix: 'SM', name: 'TV Samsung reconhecida.', pattern: /^SM-[0-9A-F]{12}$/, length: 15 },
    { prefix: 'VD', name: 'TV VIDAA reconhecida.', pattern: /^VD-[0-9A-F]{12}$/, length: 15 },
    { prefix: 'WH', name: 'Whale TV reconhecida.', pattern: /^WH-[0-9A-F]{12}$/, length: 15 },
    { prefix: 'TT', name: 'TV Titan OS reconhecida.', pattern: /^TT-[0-9A-F]{12}$/, length: 15 }
  ];
  const MAC = /^(?:[0-9A-F]{2}[:-]?){5}[0-9A-F]{2}$/;

  // "lg 3f9a21c07b44" ou "LG3F9A21C07B44" viram "LG-3F9A21C07B44".
  function normalize(value) {
    let code = value.toUpperCase().replace(/\s+/g, '');
    for (const tv of TVS) {
      if (code.startsWith(tv.prefix) && code.charAt(tv.prefix.length) !== '-' && code.length > tv.prefix.length && !MAC.test(code)) {
        code = tv.prefix + '-' + code.slice(tv.prefix.length);
      }
    }
    if (/^ROKU-[A-Z0-9]{9,}$/.test(code)) code = code.slice(0, 13) + '-' + code.slice(13);
    return code;
  }

  function read() {
    const code = normalize(input.value);
    if (!code) return { state: 'empty', code };
    if (MAC.test(code)) return { state: 'mac', code };
    const tv = TVS.find((t) => code.startsWith(t.prefix + '-'));
    if (!tv) return { state: 'unknown', code };
    if (tv.pattern.test(code)) return { state: 'ok', code, tv };
    return { state: code.length < tv.length ? 'partial' : 'unknown', code, tv };
  }

  function show(result) {
    hint.classList.remove('is-ok', 'is-error');
    if (result.state === 'ok') { hint.textContent = result.tv.name + ' Toque em Enviar minha lista.'; hint.classList.add('is-ok'); }
    else if (result.state === 'mac') hint.textContent = 'Isso é um MAC do Android. Ele é enviado em Adicionar lista.';
    else if (result.state === 'partial') hint.textContent = 'Continue digitando o código que aparece na TV.';
    else if (result.state === 'unknown') hint.textContent = 'Esse código não parece de uma TV compatível. Confira na tela do app.';
    else hint.textContent = DEFAULT;
  }

  input.addEventListener('input', () => show(read()));

  form.addEventListener('submit', (event) => {
    const result = read();
    if (result.state === 'ok') { input.value = result.code; return; }
    event.preventDefault();
    if (result.state === 'empty' || result.state === 'mac') { window.location.href = '/adicionar-lista/'; return; }
    show(result.state === 'partial' ? { state: 'unknown' } : result);
    hint.classList.add('is-error');
    input.focus();
  });
})();
