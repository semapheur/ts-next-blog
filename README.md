# Todos

- Fix z-ordering of narrow TOC
- MathBox with floating header and ToC
- Math proofs with headings and option for ToC 
- ToC for theorems with hover preview
- Theorems in Lean/coq

Long-term
- Astro w/bun + elysia/encore
- Math animations with Motion Canvas/Defined Motion
- Sveltex?
- PlotNeuralNet?
- Mermaid.js?

# Notation

- Set: mathsf
- Set collection: mathcal
- Scalar: normal
- Vector: boldsymbol
- Operator: mathrm

# Tips

## Run Typescript with Node

- Add `"type": "module"` to `package.json`
- Run .ts files with `tsx script.ts` 

## VS Code regex replacements

\$\$((.|\n)*?)\$\$
```math\n$1\n```

</summary>\n(?!\n)

#  Prompt

Implement a WebGPU-based Geogebra-style interactive graphing component for plotting mathematical functions on a two-dimensional grid. Use @lib/components/ShaderPlot2d.ts as a basis, and implement the following features:
Include a WebGL2 fallback, if WebGPU fails to load
Use a single canvas element for the component, including a GPU-based pipeline for displaying grids, axes, and axis ticks/labels.
Implement zoom and pan interaction
Support various axis layouts: cross-axis (axes intersecting at the origin) and border-axis (axes positioned along the plot boundaries). In cross-axis mode, tick labels are displayed alongside their respective axes while those axes remain within the visible viewport. When panning moves an axis outside the viewport, its tick labels are automatically repositioned to the corresponding plot boundary, ensuring coordinate values remain visible.
Include a toggleable crosshair indicating the hovered x- and y-position
Use mathjs to validate and parse mathematical expressions consumed by the component
Support the following visualizations: real-valued function plots, two-dimensional parametric curves, two-dimensional contour plots, two-dimensional quiver vector field plots, two-dimensional color heatmap
Include the following features for plotting and interacting with real-valued functions:
Multiple Function Plots: Support for displaying multiple functions at once. Assign each function an independently configurable plot color. Allow users to change function colors dynamically without altering the underlying functions or their associated interactive elements
Pointer Snapping: Optional snapping mode that automatically snaps the pointer to the nearest point on a plotted function when within a configurable proximity threshold, measured in screen pixels. Highlight the snapped point and optionally display its coordinates. When multiple functions are present, snap to the closest eligible function. Release snapping when the pointer moves beyond the specified threshold.
Interactive Tangent Lines and Derivatives: Allow users to click a function to create a draggable point constrained to its graph. Add an option for displaying the tangent line at the selected point, representing the local derivative (f'(x)). When a tangent point is dragged along the function, continuously update its position, tangent line, and derivative value in real time. Optionally display the point coordinates and numerical derivative value. Handle points where the derivative is undefined or does not exist without displaying an invalid tangent line.
Interactive Definite Integrals: Allow users to select a function and define an integration interval using two draggable boundary points constrained to its graph. Visually fill the region between the function curve and the x-axis over the selected interval. Display the corresponding definite integral:I=\int_a^b f(x),dx. Allow either boundary point to be dragged along the function, continuously updating the integration interval, filled region, and computed integral value. Distinguish positive and negative contributions to the integral using different fill colors or shading. Preserve the mathematical distinction between the signed definite integral and the total geometric area. Support multiple independently adjustable integration intervals. Ensure that integration boundaries remain valid and that the visualization handles discontinuities and non-integrable intervals gracefully.
General Interaction Requirements: Keep all interactive points attached to their corresponding functions during panning and zooming. Recompute and redraw dependent visualizations whenever their defining parameters change. Provide controls for enabling, disabling, and removing individual tangent lines and integral regions. Maintain consistent colors and visual associations between each function and its interactive elements.

# Vim motions

- `.`: repeat last action
- `<int>` + `<cmd>`: repeat `<cmd>` command by `<int>` number of times
- `Ctrl` + `o`: enter command in insert mode

- `h`: move one character left 
- `j`: move one line down
- `k`: move one line up
- `l`: move one character right

- `w`: jump to start of next word
- `b`: jump to start of previous word
- `e`: jump to end of next word

- `0`: jump to start of current line
- `^`: jump to start of text on current line
- `$`: jump to end of current line
- `%`: jump to matching bracket

- `gg`: jump to start of document
- `G`: jump to end of document
- `M`: jump to middle line of viewport
- `zz`: center viewport at current line

- `f` + `<char>`: jump to next instance of `<char>`
- `F` + `<char>`: jump to previous instance of `<char>`
- `;`: repeat last find command
- `,`: repeat last find command backwards

- `i`: enter insert before cursor
- `a`: enter insert after cursor (append)

- `I`: enter insert before line
- `A`: enter insert after line

- `v`: enter visual mode (selection)
- `R`: enter replace mode

- `yw`: copy selected word (yank)
- `yy`: copy current line
- `yi`: yank in (excluding delimiters)
    - `w`: word
    - `p`: paragraph
    - `f`: function
- `ya`: yank around (including delimiters)
    - `w`: word
    - `p`: paragraph
    - `f`: function

- `dw`: cut selected word
- `dd`: cut current line
- `di`: delete in (excluding delimiters)
    - `w`: word
    - `p`: paragraph
    - `f`: function
- `da`: delete around (including delimiters)
    - `w`: word
    - `p`: paragraph
    - `f`: function

- `p`: paste after cursor
- `P`: paste before cursor
