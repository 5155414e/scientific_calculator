# Scientific Calculator

An educational scientific calculator prototype developed through AI-assisted iteration.

## Purpose

The project explores how mathematical tools can help students understand calculations and visualise relationships rather than simply obtain numerical answers.

## Demo

**[Launch the calculator on GitHub Pages](https://5155414e.github.io/scientific_calculator/)**

[Original hosted prototype](https://quan-fx570ex-plus.plushwasp128.chatgpt.site) (access may require permission).

## Project scope

- Scientific calculations and equation-solving workflows
- Mathematical graph visualisation
- Integration and polynomial equation support
- User interface and usability improvements

Automated tests in the imported version cover arithmetic, fractions, settings, equations (including 2–4 unknowns and cubic/quartic roots), custom integration graphs, matrices, statistics, all 12 mode initialisations and service-worker offline behaviour. They do not establish complete numerical or device parity.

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
```

## GitHub Pages deployment

GitHub Pages uses the `gh-pages` branch, with the contents of `main/dist` copied to its root. When the calculator source changes, update the deployment branch with the new static files before sharing the live version.

## Source and test status

Imported the existing Site version 13 source (24 December 2026). The included offline test suite passed in the review environment. The source retains its original project branding; it is an independent educational prototype, not an official calculator product.

## Next steps

- [ ] Create demo screenshots
- [ ] Expand numerical reference tests and document limitations
