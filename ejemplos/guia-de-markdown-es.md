---
title: Guía breve de Markdown
author: Lector de documentos
lang: es
---

# Guía breve de Markdown

Markdown es texto corriente con unas pocas marcas. Se escribe en cualquier editor y es lo que suelen dar las IA. Este documento sirve de ejemplo del lector: puedes descargarlo y ver cómo está escrito.

- [Lo básico](#lo-básico)
- [Tablas y listas](#tablas-y-listas)
- [Matemáticas](#matemáticas)
- [Química](#química)

## Lo básico

La **negrita** va entre dos asteriscos y la *cursiva*, entre uno. Un enlace lleva el texto entre corchetes: [Lector de documentos](https://jjdeharo.github.io/lector-documentos/).

> Una cita empieza cada línea con el signo «mayor que».

Las notas al pie se escriben con un acento circunflejo.[^nota]

[^nota]: El texto de la nota puede ir en cualquier sitio: sale siempre al final.

El código conserva sus espacios:

```python
def media(datos):
    return sum(datos) / len(datos)
```

## Tablas y listas

| Planeta | Radio (km) | Lunas |
| --- | ---: | ---: |
| Mercurio | 2440 | 0 |
| Tierra | 6371 | 1 |
| Marte | 3390 | 2 |

- [x] Leer el enunciado
- [ ] Resolver el problema
- [ ] Repasar las unidades

## Matemáticas

Las fórmulas se escriben en LaTeX. Dentro de un párrafo van entre signos de dólar: las soluciones de $ax^2 + bx + c = 0$ dependen del signo de $\Delta = b^2 - 4ac$. Aparte, entre dobles:

$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$

También sirven las matrices y las ecuaciones alineadas:

\begin{align}
\int_0^\infty e^{-x^2}\,dx &= \frac{\sqrt{\pi}}{2} \\
\begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}
\begin{pmatrix} x \\ y \end{pmatrix} &= \begin{pmatrix} 5 \\ 6 \end{pmatrix}
\end{align}

## Química

Las reacciones van dentro de `\ce{}`. La fotosíntesis:

$$\ce{6CO2 + 6H2O ->[\text{luz}] C6H12O6 + 6O2}$$

Un equilibrio, $\ce{N2 + 3H2 <=> 2NH3}$; un ion, $\ce{SO4^2-}$; un isótopo, $\ce{^{14}_{6}C}$; y una cantidad con sus unidades, $\pu{9.8 m s-2}$.
