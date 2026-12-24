# Mi Closet

Closet virtual que funciona sin internet, en PC y celular. Las prendas y fotos se guardan en el dispositivo (IndexedDB).
Internet solo se usa para el pronóstico de [Open-Meteo](https://open-meteo.com), que no pide clave; se guardan 7 días.

- `npm run build`: genera el sitio estático en `out/` y la lista de archivos sin conexión.
- `npm start`: lo abre en esta PC, en http://localhost:4180.
- `npm test`: pruebas del motor de sugerencias.
