/*
 * O desenho do Grana (SVG), sem dependências: um balão de conversa com a folha da marca. Usado pelo ajudante (mascot.js,
 * mascot-chat.js) e pela tela de carregamento (splash.js). As cores e os movimentos estão no CSS (.gr-*).
 */
var uid = 0;
export function nextId(){ return ++uid; }

export var BALLOON = '<path class="gr-balloon" d="M80 14c38 0 66 26 66 61s-28 61-66 61c-8 0-16-1-23-3.5L28 146c-4 2-7-1-6-5l6-24C19 106 14 91 14 75c0-35 28-61 66-61Z"/>';
export var LEAF = '<g transform="translate(4.6 2.3) scale(4.6)"><path class="gr-leaf" pathLength="1" d="M9.6 22.8C10.8 14 16 9.3 23.5 8.5 22.9 16.4 18 21.8 9.6 22.8Z"/><path class="gr-vein" pathLength="1" d="M12.4 20c2.2-2.6 4.2-4.2 6.8-5.6"/></g>';

// mood: idle (parado) | happy (a folha se desenha de novo, por CSS).
export function mascotSvg(mood){
  return '<svg class="gr-svg" viewBox="0 0 160 160" data-mood="' + (mood || 'idle') + '" aria-hidden="true" focusable="false">' + BALLOON + LEAF + '</svg>';
}
