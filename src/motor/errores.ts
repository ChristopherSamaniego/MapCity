/** Quita de un mensaje de error lo que podría decir dónde estás o qué buscaste: coordenadas y direcciones web. */
export const limpiar = (texto: string): string =>
  texto
    .replace(/https?:\/\/([^/\s?#]+)[^\s)]*/g, (todo, sitio: string) => {
      // En el rastro del error las direcciones apuntan a un renglón del código: ese sí sirve
      const renglon = /(:\d+){1,2}$/.exec(todo)?.[0] ?? '';
      return `${sitio}${renglon}`;
    })
    .replace(/(?:file:\/\/)?\/(?:var|data|private|Users)\/\S*\/(?=[^/\s]+)/g, '')
    .replace(/-?\d{1,3}[.,]\d{3,}/g, '#');
