# Scientific Calculator

An educational scientific calculator prototype developed through AI-assisted iteration.

## Purpose

The project explores how mathematical tools can help students understand calculations and visualise relationships rather than simply obtain numerical answers.

## Demo

**[Launch the calculator on GitHub Pages](https://5155414e.github.io/scientific_calculator/)**

[Original hosted prototype](https://quan-fx570ex-plus.plushwasp128.chatgpt.site) (access may require permission).

## Project scope

- Scientific calculations and equation-solving workflows
- On-screen comparison of up to three linear, quadratic or cubic equations
- Integration and polynomial equation support
- User interface and usability improvements

Automated tests cover arithmetic, fractions, settings, equations (including 2–4 unknowns and cubic/quartic roots), custom integration graphs, matrices, statistics, all 12 mode initialisations and service-worker offline behaviour. They do not establish complete numerical or device parity.

## Graph equations

Tap **Graph** in the top right, enter one to three equations, then choose **Plot equations**. Use the variable button to switch between `y = f(x)` and `x = f(y)`. Enter expressions with the keypad, type them or paste the equations on separate lines.

- **Intersections** lists the coordinates for each pair and identifies tangencies, disjoint curves and identical curves.
- **Axes** shows each curve’s x- and y-intercepts.
- **Area** shows the total of all bounded regions, counting each region once. Select a shaded region to inspect it. A coordinate axis counts as a boundary when entered as `y = 0` or `x = 0`.

For example, `y = x`, `y = -x` and `y = 2` form a triangle with area 4 square units. Calculations use floating-point arithmetic. Very close roots and extreme coefficients can reduce accuracy.

## My contribution

I defined feature requirements, requested improvements to the calculator and its graphing interface, and iterated on the prototype with AI-assisted development. This project is a learning exercise, not a claim of independently implementing every algorithm.

## AI assistance disclosure

This project was developed with AI assistance, including support for code generation, implementation and debugging. My contributions are the problem definition, feature requirements, design decisions and iterative feedback described above. I do not claim to have independently written all of the source code.

## Run locally

With Python installed, start a static server from the repository root:

```sh
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000 in a browser. For the automated checks, install Node.js and run:

```sh
node tests/offline.cjs
node tests/curves.cjs
```

## GitHub Pages deployment

GitHub Pages uses the `gh-pages` branch, with the contents of `main/dist` copied to its root. When the calculator source changes, update the deployment branch with the new static files before sharing the live version.

## Source and test status

Imported the existing Site version 13 source (24 December 2026). The included offline test suite passed in the review environment. The source retains its original project branding; it is an independent educational prototype, not an official calculator product.

## Next steps

- [ ] Create demo screenshots
- [ ] Expand numerical reference tests and document limitations
