// Las imágenes del sistema viven en la nube. La lista la genera `npm run imagenes:subir`.
import mapa from "./imagenes-nube.json";

const inversa = Object.fromEntries(Object.entries(mapa).map(([ruta, url]) => [url, ruta]));
export const nube = (ruta) => mapa[ruta] ?? ruta;
export const rutaOriginal = (url) => inversa[url] ?? url;
