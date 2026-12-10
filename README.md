# NC2099 // Ficha Cyberpunk

Ficha de personaje editable y offline (PWA) para la campaña de Cyberpunk. Cualquier jugador carga su personaje; los valores base salen siempre de las fórmulas.

## Qué hace

Cuatro pestañas:

- **Combate** (inicio): turno, PA del turno (−1 / +1, se recuperan al pasar de turno), iniciativa + d10, acceso rápido (lo marcado en Equipo), resumen de atributos y habilidades, implantes activables (activar, forzar en enfriamiento por −5 de humanidad, deshacer en el mismo turno) y recursos: vitalidad, suerte, humanidad (con aviso de cyberpsicosis) y resolución (éxito automático −1, pifia → éxito −2).
- **Personaje**: hexágono de características como en la planilla, reparto de puntos (320 iniciales, la ficha nueva arranca en 0, + 5 por nivel), habilidades (INT/2+30 iniciales + PH × NV por nivel, con la INT base: los bonos a INT no suman PH; especialidad +20 y puntos ×2), méritos, rasgos y defensas/secundarias, cada uno en un desplegable.
- **Equipo**: eurodólares; armas, consumibles, accesorios (mejoras), quickhacks y otros, cada grupo con su propia lista del catálogo; implantes por ubicación (los espacios libres se ven vacíos; tocá uno para instalar ahí) y equipo/notas. Cada objeto se puede marcar como "Acceso rápido".
- Armas de fuego: munición normal, térmica, eléctrica y química, sin límite; se carga de a una bala o de a un cargador. Mejoras montables (una por tipo: mira, supresor, estabilizador); su "+N Crítico" suma al crítico del arma.
- Implantes experimentales con "-N Humanidad" (Arasaka Chimera) quitan N de humanidad en cada activación.
- **Perfil**: stats (10 puntos entre Vehículo, Equipamiento, Economía, Cyberware y Contactos), identidad, rol y manejo de fichas (nuevo, duplicar, exportar, importar, borrar).

Reglas automáticas:

- Los efectos escritos como `+N Objetivo` (implantes y méritos) se aplican solos al +/- correspondiente; "+20 Pelea, Puntería" vale para cada uno. Los negativos de implantes quedan como texto (algunos son para el enemigo). Los activables (`D 2T, CD 4T`) solo suman activos.
- Humanidad: CON/2 + DET + NV×2 + méritos. Se pierde al forzar implantes, con implantes experimentales o situaciones extremas, y se recupera (−5/−1/+1/+5 en Combate).
- Carga de implantes: el costo de los implantes al tier instalado (no depende de la humanidad). Implantes iguales en ambos brazos/manos/piernas cuentan una vez.
- Overclock de los cyberdecks: se activa y desactiva a mano en Combate; activo da −1 PA Tecnología y cuesta 3 de humanidad al activarlo y en cada turno (desactivarlo en el mismo turno lo deshace).
- Cyberpsicosis cuando la carga supera la humanidad actual: por 1–10 nivel 1, 11–20 nivel 2, 21 o más nivel 3.
- Los méritos, implantes, armas y objetos del catálogo se actualizan solos cuando cambia el Excel (se conserva cantidad, calidad, munición, mejoras y acceso rápido), salvo los editados a mano. Un mérito que ya no está en el Excel se avisa.
- Méritos con reglas propias: El profesional (crítico ×2), Fuerza de voluntad (Resolución ×2), Afilado (+5 crítico en Pelea y Puntería), Viviendo al límite (+20 al usar Estilo en lugar de otra habilidad: se toma la menor de las dos), CHOOH2 (forzar cuesta 3), Tocado por la fortuna, Trébol de 4 hojas y Rendirse, jamás.
- Redondeo hacia abajo en todo, salvo cooldowns (hacia arriba). Todo se guarda en el dispositivo; exportá el JSON como respaldo.

## Fórmulas

| Valor | Fórmula |
|---|---|
| Evasión | (DES+PER)/10 |
| Reflejos | (DES+PER)/5+10 |
| Fortaleza | (CON+FUE)/5+10 |
| Voluntad | (DET+INT)/5+10 |
| PA | DES/10+5 |
| Vitalidad | CON/2+DET/5+30 |
| Potencia | FUE/5−5 |
| Rango | PER/2 |
| Iniciativa | (DES+PER)/10 |
| Vel. de curación | CON/10−3 |
| Resolución | DET/10 |
| Suerte | 50 |
| Carga máx. | (FUE+CON)/2+20 |
| Humanidad | CON/2+DET+NV×2 |
| RAM Regen | 1 + implantes |

Costos de acciones: implantes y méritos como "-1 PA Pelea", "-2 PA Lock", "+1 Turno Lock", "-1 PA Tecnología", "+2 Duración de quickhacks", Recarga táctica o Siempre listo se aplican al PA, recarga y desenvainado de las armas y al PA, RAM y duración de los quickhacks (se muestra el valor del Excel como base). Ningún costo baja de 1 PA.

Todas están en `rules.js`.

## Actualizar el catálogo

```
python tools/build_catalog.py ruta/Cyberpunk.xlsx > catalog.js
node tools/test.js
```

Todos los méritos salen de la hoja Méritos; cada tier de un quickhack es un objeto aparte ("Ping II").

## Instalar en el celular

Abrir [la ficha](https://fedebp.github.io/vergil-cyberpunk/) desde Safari, después **Compartir → Agregar a pantalla de inicio**. Los datos quedan en el dispositivo; exportá el JSON para respaldarlos.
