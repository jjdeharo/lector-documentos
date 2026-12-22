// SPDX-License-Identifier: MIT
// Los Markdown difíciles de las pruebas
const T = String.raw;
export const MARKDOWN = {
  casos: T`# Casos

Un café cuesta 5 $ y 10 $ la docena; en otros sitios, $5 y $10. Esto es código: ` + '`$código$`' + T`. Una con llaves \$sin fórmula\$.

Cuatro formas de escribirla en el texto: $a_1 + b_1$, \(c^2\), $$d$$ y $` + '`e`' + T`$.

$$
\ce{Zn^2+ <=>[+2OH-][+2H+] \underset{\text{hidróxido}}{Zn(OH)2 v} <=>[+2OH-][+2H+] \underset{\text{complejo de cinc}}{[Zn(OH)4]^2-}}
$$

\[ \sum_{i=1}^{n} i = \frac{n(n+1)}{2} \]

\begin{equation}
f(x) = a_0 + a_1 x + a_2 x^2 + a_3 x^3 + a_4 x^4 + a_5 x^5 + a_6 x^6 + a_7 x^7 + a_8 x^8 + a_9 x^9 + a_{10} x^{10} + a_{11} x^{11}
\end{equation}

` + '```math\n\\sqrt{2}\n```' + T`

- En una lista, $\alpha$.

![Un punto](foto.png) ![De fuera](https://otra.example/foto.png) [Otro](otro.md)

<script>window.top.MAL = 1</script><img src="x" onerror="window.top.MAL=1"><a href="javascript:window.top.MAL=1" onclick="window.top.MAL=1">Pulsa</a><iframe src="https://otra.example/"></iframe>
`,
  antiguo: Buffer.from('# Una canción\n\ncanción', 'latin1'),
  vacio: '',
  largo: Array.from({ length: 40 }, (_, i) => `## Parte ${i + 1}\n\n${'Texto de relleno para que ocupe lo suyo. '.repeat(100)}\n`).join('\n'),
};
