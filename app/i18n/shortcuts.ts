import type { Localized } from "~/lib/paths";
import type { ToolId } from "~/lib/types";

type Action =
  | "undo"
  | "redo"
  | "remove"
  | "deselect"
  | "move"
  | "moveFar"
  | "duplicate"
  | "copy"
  | "paste"
  | "editText"
  | "resize"
  | "resizeArea"
  | "aimColor"
  | "pickColor"
  | "selectAll"
  | "movePage"
  | "removePage"
  | "play"
  | "nextChange"
  | "previousChange"
  | "zoom"
  | "fitView"
  | "pan"
  | "calculate"
  | "eraseLast"
  | "clearAll"
  | "operate";

export type ShortcutTexts = {
  title: string;
  close: string;
  general: string;
  search: string;
  focusSearch: string;
  help: string;
  escape: string;
  run: string;
  or: string;
  space: string;
  delete: string;
  actions: Record<Action, string>;
};

export const shortcutTexts: Localized<ShortcutTexts> = {
  es: {
    title: "Atajos de teclado",
    close: "Cerrar",
    general: "En todo el sitio",
    search: "Buscar herramientas",
    focusSearch: "Ir a la búsqueda",
    help: "Ver estos atajos",
    escape: "Cerrar o borrar la búsqueda",
    run: "Acción principal",
    or: "o",
    space: "Espacio",
    delete: "Supr",
    actions: {
      undo: "Deshacer",
      redo: "Rehacer",
      remove: "Borrar lo elegido",
      deselect: "Quitar la selección",
      move: "Mover lo elegido",
      moveFar: "Mover de 10 en 10 pt",
      duplicate: "Duplicar lo elegido",
      copy: "Copiar lo elegido",
      paste: "Pegar en esta página",
      editText: "Escribir en el texto elegido",
      resize: "Agrandar o achicar la firma",
      resizeArea: "Cambiar el tamaño de la zona",
      aimColor: "Mover el cuentagotas",
      pickColor: "Copiar el color de ese punto",
      selectAll: "Elegir todas las páginas",
      movePage: "Mover la página elegida",
      removePage: "Quitar la página elegida",
      play: "Reproducir o pausar",
      nextChange: "Siguiente cambio",
      previousChange: "Cambio anterior",
      zoom: "Acercar o alejar el diagrama",
      fitView: "Ver el diagrama entero",
      pan: "Mover el diagrama",
      calculate: "Calcular",
      eraseLast: "Borrar lo último",
      clearAll: "Borrar todo",
      operate: "Sumar, restar, multiplicar o dividir",
    },
  },
  pt: {
    title: "Atalhos de teclado",
    close: "Fechar",
    general: "Em todo o site",
    search: "Buscar ferramentas",
    focusSearch: "Ir para a busca",
    help: "Ver estes atalhos",
    escape: "Fechar ou apagar a busca",
    run: "Ação principal",
    or: "ou",
    space: "Espaço",
    delete: "Del",
    actions: {
      undo: "Desfazer",
      redo: "Refazer",
      remove: "Apagar o selecionado",
      deselect: "Tirar a seleção",
      move: "Mover o selecionado",
      moveFar: "Mover de 10 em 10 pt",
      duplicate: "Duplicar o selecionado",
      copy: "Copiar o selecionado",
      paste: "Colar nesta página",
      editText: "Escrever no texto selecionado",
      resize: "Aumentar ou diminuir a assinatura",
      resizeArea: "Mudar o tamanho da área",
      aimColor: "Mover o conta-gotas",
      pickColor: "Copiar a cor desse ponto",
      selectAll: "Selecionar todas as páginas",
      movePage: "Mover a página selecionada",
      removePage: "Remover a página selecionada",
      play: "Tocar ou pausar",
      nextChange: "Próxima alteração",
      previousChange: "Alteração anterior",
      zoom: "Aproximar ou afastar o diagrama",
      fitView: "Ver o diagrama inteiro",
      pan: "Mover o diagrama",
      calculate: "Calcular",
      eraseLast: "Apagar o último",
      clearAll: "Limpar tudo",
      operate: "Somar, subtrair, multiplicar ou dividir",
    },
  },
  en: {
    title: "Keyboard shortcuts",
    close: "Close",
    general: "Anywhere",
    search: "Search tools",
    focusSearch: "Go to search",
    help: "Show these shortcuts",
    escape: "Close or clear the search",
    run: "Main action",
    or: "or",
    space: "Space",
    delete: "Del",
    actions: {
      undo: "Undo",
      redo: "Redo",
      remove: "Delete the selection",
      deselect: "Clear the selection",
      move: "Move the selection",
      moveFar: "Move 10 pt at a time",
      duplicate: "Duplicate the selection",
      copy: "Copy the selection",
      paste: "Paste on this page",
      editText: "Type in the selected text",
      resize: "Make the signature bigger or smaller",
      resizeArea: "Resize the area",
      aimColor: "Move the eyedropper",
      pickColor: "Copy the color at that spot",
      selectAll: "Select all pages",
      movePage: "Move the selected page",
      removePage: "Remove the selected page",
      play: "Play or pause",
      nextChange: "Next change",
      previousChange: "Previous change",
      zoom: "Zoom the diagram in or out",
      fitView: "Fit the whole diagram",
      pan: "Move the diagram",
      calculate: "Calculate",
      eraseLast: "Delete the last entry",
      clearAll: "Clear everything",
      operate: "Add, subtract, multiply or divide",
    },
  },
};

export const toolShortcuts: Partial<Record<ToolId, readonly (readonly [keys: string, action: Action])[]>> = {
  "audio-trim": [["space", "play"]],
  "diagram-editor": [
    ["plus minus", "zoom"],
    ["0", "fitView"],
    ["arrows", "pan"],
  ],
  "image-palette": [
    ["arrows", "aimColor"],
    ["enter", "pickColor"],
  ],
  "scientific-calculator": [
    ["enter =", "calculate"],
    ["backspace", "eraseLast"],
    ["escape", "clearAll"],
    ["plus minus * /", "operate"],
  ],
  "pdf-compare": [
    ["j", "nextChange"],
    ["k", "previousChange"],
  ],
  "pdf-editor": [
    ["mod+z", "undo"],
    ["mod+shift+z", "redo"],
    ["delete", "remove"],
    ["mod+d", "duplicate"],
    ["mod+c", "copy"],
    ["mod+v", "paste"],
    ["arrows", "move"],
    ["shift+arrows", "moveFar"],
    ["enter", "editText"],
    ["escape", "deselect"],
  ],
  "pdf-organize": [
    ["mod+z", "undo"],
    ["mod+shift+z", "redo"],
    ["mod+a", "selectAll"],
    ["alt+arrowleft alt+arrowright", "movePage"],
    ["delete", "removePage"],
  ],
  "pdf-sign": [
    ["delete", "remove"],
    ["arrows", "move"],
    ["plus minus", "resize"],
  ],
  "photo-blur": [
    ["mod+z", "undo"],
    ["mod+shift+z", "redo"],
    ["arrows", "move"],
    ["alt+arrows", "resizeArea"],
    ["delete", "remove"],
    ["escape", "deselect"],
  ],
};
