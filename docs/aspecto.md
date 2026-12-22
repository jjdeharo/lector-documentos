# Cambiar el aspecto

El lector se amolda a una web dando valor a estas variables en la hoja de estilos de la web. No hace falta tocar `lector.css`, y así se puede
poner al día sin perder nada.

```css
.lector-documentos { … }                 /* siempre */
.lector-documentos.tema-oscuro { … }     /* con el tema oscuro de la web */
.lector-documentos.pagina-oscura { … }   /* cuando se lee en página oscura */
```

Lo que se pone en `.lector-documentos` vale también en oscuro, salvo que se diga otra cosa en las otras dos. Son cosas distintas: el tema es el de la web (opción
`tema`) y la página la elige quien lee.

| Variable | Qué pinta |
| --- | --- |
| `--lector-letra` | El tipo de letra de los botones y paneles |
| `--lector-barra`, `--lector-barra-letra` | Las barras de arriba y de abajo |
| `--lector-mesa` | Lo que hay alrededor de la página. Admite un degradado o una imagen |
| `--lector-senal`, `--lector-senal-letra` | Lo elegido o abierto |
| `--lector-foco` | El borde de lo que se maneja con el teclado |
| `--lector-acento` | La pestaña y la miniatura en que se está, y las casillas |
| `--lector-campo`, `--lector-campo-letra` | Donde se escribe |
| `--lector-flecha`, `--lector-flecha-letra` | Los botones redondos sobre la página |
| `--lector-panel`, `-panel-letra`, `-panel-suave`, `-panel-raya` | El índice, el aspecto y los avisos |
| `--lector-radio` | Lo redondos que son los botones; `0px` para esquinas rectas (con la unidad) |
| `--lector-marca`, `--lector-marca-oscura` | Lo buscado, en la página clara y en la oscura. Tiene que dejar ver el texto |
| `--lector-papel`, `--lector-tinta` | La página de un EPUB o de un Markdown |
| `--lector-papel-oscuro`, `--lector-tinta-oscura`, `--lector-enlace-oscuro` | Lo mismo, en página oscura |

La página de un PDF viene dibujada y no cambia de color: en oscuro se invierte.

Al elegir colores, el texto debe tener un contraste de al menos 4,5 con su fondo: barra con su letra, señal con la suya, panel con sus dos letras y papel con tinta.

## Más allá de las variables

Las clases empiezan por `lec-` y se pueden retocar desde fuera (`.lector-documentos .lec-barra { … }`), pero pueden cambiar de una versión a otra; las variables, no sin avisar en el
[CHANGELOG](../CHANGELOG.md).
