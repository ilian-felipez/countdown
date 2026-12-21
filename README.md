# Cuenta regresiva para Navidad

Cuenta regresiva hasta el **25 de diciembre a las 00:00 (UTC−4)**, con dígitos que ruedan, nieve, un fondo aurora que cambia de color durante diciembre y confeti cuando llega la Navidad.

HTML, CSS y JS puros, sin dependencias ni build.

## Horario

Toda la cuenta se calcula en **UTC−4**, sin importar desde dónde se abra la página. Un visitante en España o en México verá el mismo tiempo restante: el que falta para la medianoche del 25 en UTC−4.

- Durante el 25 de diciembre (UTC−4) muestra "¡Feliz Navidad!" y lanza confeti.
- El 26 pasa sola a contar hacia la Navidad del año siguiente.

## Cómo cambia cada día

| Faltan | Fase | Aspecto |
|--------|------|---------|
| más de 24 | `far` | noche azul tenue, poca nieve |
| 24 – 15 | `advent` | azul helado |
| 14 – 8 | `close` | aurora boreal verde |
| 7 – 2 | `week` | rojo y dorado, guirnalda de luces |
| 1 | `eve` | Nochebuena: carmesí, nieve intensa |
| 0 | `xmas` | "¡Feliz Navidad!" en dorado y confeti |

Además, hay un calendario de Adviento que se va llenando y varios mensajes por día, que se escriben letra a letra, se borran y dan paso al siguiente. Están en `MESSAGES`, en `app.js`: es una matriz `[díasQueFaltan][mensaje]`.

Para cambiar la zona horaria, edita `OFFSET_H` y `TZ` al principio de `app.js`.

## Última semana: un fondo distinto cada día

Desde el **lunes de la semana de Navidad** (en 2026, el lunes 21) cada día tiene su propia escena, y todo se intensifica día a día: más elementos, más brillo, más nieve y luces más rápidas.

| Día (2026) | Escena | Intensidad |
|---|---|---|
| Lunes 21 | Noche de velas | 20 % |
| Martes 22 | Bosque nevado con luna | 40 % |
| Miércoles 23 | Noche estrellada con estrellas fugaces | 60 % |
| Jueves 24 | Estrella de Belén con rayos | 80 % |
| Viernes 25 | Dorado con rayos y luces | 100 % |

Si otro año la Navidad cae en sábado o domingo, se suman *Bastones de caramelo* y *Escarcha* al principio de la semana.

## El 25 de diciembre

Al entrar en la página (o al dar la medianoche):

1. La pantalla se queda negra y aparece una estrella dorada.
2. La estrella crece y estalla en un destello.
3. Fuegos artificiales y confeti durante unos 12 segundos.
4. "¡Feliz Navidad!" entra letra a letra en dorado.
5. Durante el resto del día siguen saliendo fuegos artificiales sueltos.

## Nieve acumulada

Los copos se van acumulando abajo y forman lomas suaves. Cuanto más cerca está Navidad, más nieve cae y más alto puede llegar el montón.

## Notificaciones

El icono de **campana** (arriba a la derecha) pide permiso y avisa **1 hora antes** y **a medianoche**.

- Solo funcionan con la página abierta (en otra pestaña o minimizada también). GitHub Pages es estático: avisar con la página cerrada requeriría un servidor *push*.
- Necesitan `https` o `localhost`. Abriendo `index.html` con doble clic no funcionan: usa `npx serve .`.
- En iPhone solo funcionan si la página se añade a la pantalla de inicio.

## Atajos

- `C`: copiar el enlace
- `F`: pantalla completa
- Barra espaciadora: confeti

## Publicación

Publicada con GitHub Pages desde la rama `main`: **https://ilian-felipez.github.io/countdown/**

Cualquier `git push` a `main` actualiza la página en uno o dos minutos.

## Probar en local

Abre `index.html` directamente, o sirve la carpeta (necesario para probar las notificaciones):

```bash
npx serve .
```
